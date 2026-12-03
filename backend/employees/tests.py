from datetime import date, timedelta
from django.test import TestCase
from django.utils import timezone

from employees.models import Hub, Employee, Attendance, ManualAttendance, LeaveRequest, Payroll
from employees.ml.attrition_model import train_and_evaluate_attrition_models
from employees.ml.leave_demand_model import forecast_future_leave_demand
from employees.ml.workforce_risk_model import evaluate_workforce_staffing_risk


class WorkforcePredictionModelsTest(TestCase):
    def setUp(self):
        today = timezone.localdate()
        self.hub1 = Hub.objects.create(
            name='Lucena Delivery Hub',
            location='Lucena',
            city='Lucena',
            address='Lucena City',
            latitude=13.9372,
            longitude=121.6174,
        )
        self.hub2 = Hub.objects.create(
            name='Candelaria Hub',
            location='Candelaria',
            city='Candelaria',
            address='Candelaria Quezon',
            latitude=13.9311,
            longitude=121.4233,
        )

        # Create 8 active staff and 2 resigned staff
        self.active_emps = []
        positions = ['Delivery Rider', 'Sorter', 'Checker', 'Scanner', 'Delivery Rider', 'Loader', 'Admin Lead', 'Courier']
        for i in range(8):
            emp = Employee.objects.create(
                employee_id=f'EMP-{100 + i}',
                firstname=f'Worker{i}',
                lastname='Test',
                position=positions[i],
                employment_type='Full-time' if i % 2 == 0 else 'OCW',
                status='Active',
                hub=self.hub1 if i < 5 else self.hub2,
                date_of_birth=date(1995, 5, 10),
                hired_date=today - timedelta(days=400 if i % 2 == 0 else 90),
            )
            self.active_emps.append(emp)

        for j in range(2):
            Employee.objects.create(
                employee_id=f'EMP-{200 + j}',
                firstname=f'Former{j}',
                lastname='Staff',
                position='Sorter',
                employment_type='Full-time',
                status='Resign',
                hub=self.hub1,
                date_of_birth=date(1998, 3, 12),
                hired_date=today - timedelta(days=200),
            )

        # Add automatic and manual attendance (including 'Late' and 'Absent')
        for day_offset in range(1, 6):
            d = today - timedelta(days=day_offset)
            Attendance.objects.create(
                employee=self.active_emps[0],
                date=d,
                status='Late' if day_offset <= 2 else 'Present',
            )
            ManualAttendance.objects.create(
                employee=self.active_emps[1],
                date=d,
                status='Absent' if day_offset <= 4 else 'Present',
            )

        # Add Payroll for worker 0 (high overtime)
        Payroll.objects.create(
            employee=self.active_emps[0],
            period_start=today - timedelta(days=15),
            period_end=today - timedelta(days=1),
            basic_salary=18000,
            overtime_hours=28,
        )

        # Add recent and upcoming leave requests
        LeaveRequest.objects.create(
            employee=self.active_emps[0],
            start_date=today - timedelta(days=10),
            end_date=today - timedelta(days=9),
            status='approved',
        )
        LeaveRequest.objects.create(
            employee=self.active_emps[2],
            start_date=today + timedelta(days=2),
            end_date=today + timedelta(days=3),
            status='approved',
        )

    def test_attrition_only_predicts_active_and_reads_manual_and_late_attendance(self):
        result = train_and_evaluate_attrition_models()
        self.assertEqual(result['total_analyzed'], 8)
        self.assertEqual(len(result['employee_predictions']), 8)
        self.assertEqual(
            result['high_risk_count'] + result['medium_risk_count'] + result['low_risk_count'],
            8,
        )
        self.assertTrue(len(result['insights']) >= 1)

        preds_by_code = {e['code']: e for e in result['employee_predictions']}
        # Worker0 had 3 Present + 2 Late => 100% attended (not 60% or 0%)
        self.assertEqual(preds_by_code['EMP-100']['attendance_rate'], 100.0)
        self.assertEqual(preds_by_code['EMP-100']['overtime_hours'], 28.0)
        # Worker1 had ManualAttendance: 4 Absent + 1 Present => 20.0%
        self.assertEqual(preds_by_code['EMP-101']['attendance_rate'], 20.0)
        # Worker2 had no attendance logs => should NOT be 0.0%
        self.assertGreater(preds_by_code['EMP-102']['attendance_rate'], 80.0)

    def test_leave_demand_and_staffing_balance_consistency(self):
        attrition = train_and_evaluate_attrition_models()
        leave = forecast_future_leave_demand(days_ahead=14)
        risk = evaluate_workforce_staffing_risk(horizon_days=14, attrition_data=attrition, leave_data=leave)

        self.assertEqual(leave['active_workforce'], 8)
        self.assertEqual(len(leave['daily_forecasts']), 14)
        self.assertEqual(sum(h['predicted_leaves'] for h in leave['hub_leave_demand']), leave['predicted_leave_requests'])
        self.assertEqual(sum(r['predicted_leaves'] for r in leave['role_leave_demand']), leave['predicted_leave_requests'])
        self.assertTrue(len(leave['insights']) >= 1)

        # Verify Staffing Balance exact arithmetic & sign convention
        self.assertEqual(risk['total_active_workers'], 8)
        for hub_rec in risk['hub_records']:
            expected_avail = max(
                0,
                hub_rec['current_active'] - hub_rec['predicted_leave'] - hub_rec['predicted_attrition'],
            )
            self.assertEqual(hub_rec['estimated_available'], expected_avail)
            self.assertEqual(
                hub_rec['staffing_gap'],
                hub_rec['estimated_available'] - hub_rec['required_workers'],
            )
        self.assertEqual(
            risk['total_staffing_gap'],
            risk['total_estimated_available'] - risk['total_required_workers'],
        )
        # Exactly one matrix cell should be active
        active_cells = [c for c in risk['matrix_cells'] if c['active_case']]
        self.assertEqual(len(active_cells), 1)
        self.assertTrue(len(risk['insights']) >= 1)
