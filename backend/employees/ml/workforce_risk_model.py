"""
Integrated Workforce Staffing & Availability Risk Model
3PL Workforce Management System
Combines Employee Attrition + Future Leave Demand + Operational Workload
"""

import math
from typing import Dict, Any, List
from employees.models import Hub
from employees.ml.attrition_model import train_and_evaluate_attrition_models
from employees.ml.leave_demand_model import forecast_future_leave_demand


def _generate_staffing_insights(
    hub_records: List[Dict[str, Any]],
    total_active: int,
    total_available: int,
    total_required: int,
    total_gap: int,
    horizon_days: int,
) -> List[Dict[str, str]]:
    """Generate clear, operational insights on hub staffing balance."""
    insights: List[Dict[str, str]] = []
    if not hub_records:
        return insights

    deficit_hubs = [h for h in hub_records if h['staffing_gap'] < 0]
    critical_hubs = [h for h in hub_records if h['risk_level'] == 'Critical']
    high_hubs = [h for h in hub_records if h['risk_level'] == 'High']
    balanced_hubs = [h for h in hub_records if h['staffing_gap'] >= 0]

    # 1. Network-wide balance
    if total_gap < 0:
        insights.append({
            'title': 'Network Staffing Deficit',
            'detail': f"Projected available staff ({total_available}) is {abs(total_gap)} workers short of the {total_required} needed over the next {horizon_days} days.",
            'level': 'warning' if len(critical_hubs) == 0 else 'critical',
        })
    else:
        insights.append({
            'title': 'Network Coverage Healthy',
            'detail': f"Projected available staff ({total_available}) covers the {total_required} required baseline (+{total_gap} net buffer) over the next {horizon_days} days.",
            'level': 'positive',
        })

    # 2. Priority hubs needing action
    if deficit_hubs:
        worst = sorted(deficit_hubs, key=lambda h: h['staffing_gap'])[:2]
        hub_names = ', '.join(f"{h['hub_name']} ({h['staffing_gap']})" for h in worst)
        insights.append({
            'title': 'Priority Hubs to Cover',
            'detail': f"{len(deficit_hubs)} hub(s) show a projected shortfall, led by {hub_names}. Prepare standby OCW riders or cross-hub dispatch.",
            'level': 'critical' if critical_hubs else 'warning',
        })
    else:
        insights.append({
            'title': 'Balanced Hub Distribution',
            'detail': f"All {len(hub_records)} delivery hubs maintain adequate staffing coverage with no immediate shortages.",
            'level': 'positive',
        })

    # 3. Risk distribution summary
    insights.append({
        'title': 'Hub Risk Breakdown',
        'detail': f"{len(critical_hubs)} Critical, {len(high_hubs)} High, and {len(balanced_hubs)} Balanced hubs out of {len(hub_records)} active centers.",
        'level': 'critical' if critical_hubs else ('warning' if high_hubs else 'neutral'),
    })

    return insights[:3]


def evaluate_workforce_staffing_risk(
    horizon_days: int = 14,
    attrition_data: Dict[str, Any] | None = None,
    leave_data: Dict[str, Any] | None = None,
) -> Dict[str, Any]:
    """
    Synthesize horizon-scaled Attrition Probability and Leave Demand forecasts
    with Hub-level capacity requirements.

    Consistent Formula & Sign Convention:
      Available = max(0, Active - Predicted Leave - Predicted Attrition)
      Net Gap   = Available - Required
                  (Negative = Deficit/Shortage, Zero/Positive = Balanced/Surplus)
    """
    if attrition_data is None:
        attrition_data = train_and_evaluate_attrition_models()
    if leave_data is None:
        leave_data = forecast_future_leave_demand(days_ahead=horizon_days)

    emp_predictions = attrition_data.get('employee_predictions', [])
    hub_leaves_map = {
        h['hub_name']: int(h.get('predicted_leaves', 0))
        for h in leave_data.get('hub_leave_demand', [])
    }

    # Check if holiday proximity elevates workload demand in this window
    daily_forecasts = leave_data.get('daily_forecasts', [])
    holiday_day_count = sum(1 for d in daily_forecasts if d.get('holiday_proximate'))
    peak_workload_multiplier = 1.05 if holiday_day_count >= 2 else 1.0

    # Group active employees by hub
    emps_by_hub: Dict[str, List[Dict[str, Any]]] = {}
    for e in emp_predictions:
        if e.get('status') == 'Active':
            emps_by_hub.setdefault(e.get('hub', ''), []).append(e)

    hubs = list(Hub.objects.only('id', 'name', 'location', 'city').order_by('name'))
    hub_records = []

    total_required_all = 0
    total_active_all = 0
    total_leave_all = 0
    total_attrition_all = 0
    total_available_all = 0
    total_gap_all = 0

    # Scale annual/elevated attrition probabilities down to the forecast window (7/14/30 days)
    # High-risk (>=60%) staff carry higher near-term separation hazard than low-risk staff.
    horizon_scale = horizon_days / 180.0

    for hub in hubs:
        hub_name = hub.name
        hub_emps = emps_by_hub.get(hub_name, [])
        current_active = len(hub_emps)

        # Predicted Leave for this hub (from leave demand model)
        predicted_leave = hub_leaves_map.get(hub_name, 0)

        # Horizon-scaled expected attrition count for this hub
        expected_attrition_float = 0.0
        for e in hub_emps:
            prob = float(e.get('resignation_probability_pct', 15.0)) / 100.0
            weight = 1.5 if prob >= 0.60 else (1.15 if prob >= 0.30 else 0.75)
            expected_attrition_float += prob * weight * horizon_scale
        predicted_attrition = int(round(expected_attrition_float))

        # Transparent availability calculation (exact integer subtraction)
        estimated_available = max(0, current_active - predicted_leave - predicted_attrition)

        # Required headcount: active baseline adjusted slightly for peak holiday periods
        required_workers = int(math.ceil(current_active * peak_workload_multiplier)) if current_active > 0 else 0

        # Net Gap: Available - Required (Negative = Deficit/Shortage, >= 0 = Surplus/Balanced)
        staffing_gap = estimated_available - required_workers

        # Deficit Ratio: positive fraction when short, 0 when balanced/surplus
        shortage = max(0, required_workers - estimated_available)
        deficit_ratio = shortage / max(1, required_workers) if required_workers > 0 else 0.0

        if current_active == 0:
            risk_level = 'Low'
            risk_color = '#10B981'
            action_recommendation = 'No active staff assigned to this hub.'
        elif deficit_ratio >= 0.25:
            risk_level = 'Critical'
            risk_color = '#8B0000'
            action_recommendation = 'Deploy cross-hub support riders and approve standby OCW coverage.'
        elif deficit_ratio >= 0.12:
            risk_level = 'High'
            risk_color = '#D97706'
            action_recommendation = 'Activate standby OCW riders and stagger non-urgent leave approvals.'
        elif shortage > 0:
            risk_level = 'Medium'
            risk_color = '#F59E0B'
            action_recommendation = 'Monitor daily attendance and keep backup riders on call.'
        else:
            risk_level = 'Low'
            risk_color = '#10B981'
            action_recommendation = 'Staffing is balanced and meets operational targets.'

        expected_workload_parcels = current_active * 170 * horizon_days

        hub_records.append({
            'hub_id': hub.id,
            'hub': hub_name,
            'hub_name': hub_name,
            'location': hub.location or hub.city or 'Quezon',
            'current_active': current_active,
            'active_workers': current_active,
            'required_workers': required_workers,
            'predicted_leave': predicted_leave,
            'predicted_attrition': predicted_attrition,
            'estimated_available': estimated_available,
            'staffing_gap': staffing_gap,
            'expected_workload_parcels': expected_workload_parcels,
            'status': risk_level,
            'risk_level': risk_level,
            'risk_color': risk_color,
            'recommended_action': action_recommendation,
            'action_recommendation': action_recommendation,
        })

        total_required_all += required_workers
        total_active_all += current_active
        total_leave_all += predicted_leave
        total_attrition_all += predicted_attrition
        total_available_all += estimated_available
        total_gap_all += staffing_gap

    # Sort hubs by largest deficit first so priority hubs appear at the top
    hub_records.sort(key=lambda r: (r['staffing_gap'], -r['current_active']))

    overall_shortage = max(0, total_required_all - total_available_all)
    overall_deficit_ratio = overall_shortage / max(1, total_required_all)
    if overall_deficit_ratio >= 0.20:
        overall_risk = 'High'
    elif overall_deficit_ratio >= 0.08:
        overall_risk = 'Medium'
    else:
        overall_risk = 'Low'

    # Accurate 3x3 Matrix active cell selection
    leave_rate = total_leave_all / max(1, total_active_all)
    if leave_rate >= 0.08:
        leave_tier = 'High'
    elif leave_rate >= 0.03:
        leave_tier = 'Medium'
    else:
        leave_tier = 'Low'

    if holiday_day_count >= 2:
        workload_tier = 'High'
    elif total_active_all > 0:
        workload_tier = 'Medium'
    else:
        workload_tier = 'Low'

    matrix_definitions = [
        ('Low', 'Low', 'Low Risk'),
        ('Low', 'Medium', 'Low Risk'),
        ('Low', 'High', 'Medium Risk'),
        ('Medium', 'Low', 'Low Risk'),
        ('Medium', 'Medium', 'Medium Risk'),
        ('Medium', 'High', 'High Risk'),
        ('High', 'Low', 'Medium Risk'),
        ('High', 'Medium', 'High Risk'),
        ('High', 'High', 'Critical Risk'),
    ]
    matrix_cells = [
        {
            'leave_demand': l_lvl,
            'workload': w_lvl,
            'risk': r_label,
            'active_case': (l_lvl == leave_tier and w_lvl == workload_tier),
        }
        for l_lvl, w_lvl, r_label in matrix_definitions
    ]

    insights = _generate_staffing_insights(
        hub_records,
        total_active_all,
        total_available_all,
        total_required_all,
        total_gap_all,
        horizon_days,
    )

    return {
        'horizon_days': horizon_days,
        'overall_risk': overall_risk,
        'total_active_workers': total_active_all,
        'total_required_workers': total_required_all,
        'total_predicted_leave': total_leave_all,
        'total_predicted_attrition': total_attrition_all,
        'total_estimated_available': total_available_all,
        'total_staffing_gap': total_gap_all,
        'hub_records': hub_records,
        'matrix_cells': matrix_cells,
        'insights': insights,
        'academic_disclaimer': 'Staffing estimates subtract projected leave and short-term attrition risk from active headcount to highlight potential hub shortfalls.',
    }
