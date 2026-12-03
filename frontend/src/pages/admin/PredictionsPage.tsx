import React, { useState, useMemo } from 'react';
import { Sidebar } from '@/components/Sidebar';
import AdminMobileProfile from '@/components/AdminMobileProfile';
import { SkeletonModelDetail } from '@/components/Skeleton';
import { useGetPredictionsOverview } from '@/hooks/useQueries';
import {
  AlertTriangle,
  Search,
  RefreshCw,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';

const BRAND_RED = '#8B0000';

const formatShortLabel = (val: string, max = 18) => {
  if (!val) return '';
  return val.length > max ? `${val.slice(0, max - 1)}…` : val;
};

const RiskPill: React.FC<{ level?: string }> = ({ level = 'Low' }) => {
  const normalized = level.toLowerCase();
  const isCritical = normalized.includes('critical');
  const isHigh = normalized.includes('high');
  const isMedium = normalized.includes('medium') || normalized.includes('tight') || normalized.includes('moderate');

  if (isCritical || isHigh) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-700 whitespace-nowrap">
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            isCritical ? 'bg-[#8B0000]' : 'bg-amber-600'
          }`}
        />
        {level}
      </span>
    );
  }

  if (isMedium) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
        {level}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
      {level}
    </span>
  );
};

interface InsightItem {
  title: string;
  detail: string;
  level?: string;
}

const InsightsSection: React.FC<{ insights?: InsightItem[] }> = ({ insights }) => {
  if (!insights || insights.length === 0) return null;

  const dotColor = (level?: string) => {
    if (level === 'critical') return 'bg-[#8B0000]';
    if (level === 'warning') return 'bg-amber-500';
    if (level === 'positive') return 'bg-emerald-600';
    return 'bg-gray-400';
  };

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          Key Takeaways
        </h2>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">
          Auto-generated from current data
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        {insights.map((item, idx) => (
          <div
            key={idx}
            className="p-3.5 rounded-lg bg-gray-50/80 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 space-y-1"
          >
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor(item.level)}`} />
              <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                {item.title}
              </span>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
              {item.detail}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PredictionsPage: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'attrition' | 'leave' | 'workforce'>('attrition');
  const [horizonDays, setHorizonDays] = useState<number>(14);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedHubFilter, setSelectedHubFilter] = useState<string>('all');
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<string>('all');
  const [selectedEmployeeModal, setSelectedEmployeeModal] = useState<any | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const { data: overviewData, isLoading, isError, refetch, isFetching } = useGetPredictionsOverview(horizonDays);

  const attrition = overviewData?.attrition;
  const leaveDemand = overviewData?.leave_demand;
  const staffingRisk = overviewData?.staffing_risk;

  const filteredEmployees = useMemo(() => {
    if (!attrition?.employee_predictions) return [];
    return attrition.employee_predictions.filter((emp: any) => {
      const q = searchTerm.toLowerCase();
      const matchSearch =
        emp.name.toLowerCase().includes(q) ||
        emp.code.toLowerCase().includes(q) ||
        emp.role.toLowerCase().includes(q);
      const matchHub = selectedHubFilter === 'all' || emp.hub === selectedHubFilter;
      const matchRisk =
        selectedRiskFilter === 'all' || emp.risk_level.toLowerCase() === selectedRiskFilter.toLowerCase();
      return matchSearch && matchHub && matchRisk;
    });
  }, [attrition, searchTerm, selectedHubFilter, selectedRiskFilter]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedHubFilter, selectedRiskFilter]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, currentPage, pageSize]);

  const featureImportanceData = useMemo(() => {
    if (!attrition?.global_feature_importance) return [];
    return attrition.global_feature_importance.slice(0, 6).map((item: any) => ({
      ...item,
      label: item.label || item.feature || item.key,
      importance: Number(item.importance ?? item.importance_pct ?? 0),
    }));
  }, [attrition]);

  const dailyForecastData = useMemo(() => {
    if (!leaveDemand?.daily_forecasts) return [];
    return leaveDemand.daily_forecasts.map((d: any) => ({
      ...d,
      expected_leaves: Number(d.expected_leaves ?? d.predicted_leave_count ?? 0),
    }));
  }, [leaveDemand]);

  const hubLeaveData = useMemo(() => {
    if (!leaveDemand?.hub_leave_demand) return [];
    return leaveDemand.hub_leave_demand.map((h: any) => ({
      ...h,
      hub_name: h.hub_name || h.hub || 'Delivery Center',
      predicted_leaves: Number(h.predicted_leaves ?? h.expected_leaves ?? 0),
    }));
  }, [leaveDemand]);

  const roleLeaveData = useMemo(() => {
    if (!leaveDemand?.role_leave_demand) return [];
    return leaveDemand.role_leave_demand.map((r: any) => ({
      ...r,
      predicted_leaves: Number(r.predicted_leaves ?? r.expected_leaves ?? 0),
    }));
  }, [leaveDemand]);

  const uniqueHubs = useMemo(() => {
    if (!attrition?.employee_predictions) return [];
    const hubs = new Set<string>();
    attrition.employee_predictions.forEach((emp: any) => {
      if (emp.hub) hubs.add(emp.hub);
    });
    return Array.from(hubs);
  }, [attrition]);

  const peakDay = useMemo(() => {
    if (!leaveDemand?.daily_forecasts || leaveDemand.daily_forecasts.length === 0) return null;
    return [...leaveDemand.daily_forecasts].sort(
      (a: any, b: any) =>
        Number(b.expected_leaves ?? b.predicted_leave_count ?? 0) -
        Number(a.expected_leaves ?? a.predicted_leave_count ?? 0)
    )[0];
  }, [leaveDemand]);

  const tabs: Array<{ id: 'attrition' | 'leave' | 'workforce'; label: string }> = [
    { id: 'attrition', label: 'Attrition Risk' },
    { id: 'leave', label: 'Leave Forecast' },
    { id: 'workforce', label: 'Staffing Balance' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-dark-bg text-gray-900 dark:text-gray-100">
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} />

      <div className="lg:ml-64 flex flex-col min-h-screen min-w-0">
        <AdminMobileProfile />

        {/* Page Header */}
        <header className="hidden md:flex bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-6 lg:px-8 py-4 items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Workforce Predictions
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Resignation risk, leave demand forecast, and hub staffing balance
            </p>
          </div>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 transition-colors disabled:opacity-50 shrink-0"
            title="Refresh data"
          >
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
            <span>{isFetching ? 'Updating...' : 'Refresh'}</span>
          </button>
        </header>

        {/* Sub-navigation & Horizon Filter */}
        <div className="sticky top-0 z-20 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar -mb-px" aria-label="Prediction sections">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 py-3 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[#8B0000] text-gray-900 dark:text-white font-semibold'
                        : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {(activeTab === 'leave' || activeTab === 'workforce') && (
              <div className="flex items-center gap-2 py-2 sm:py-0 shrink-0">
                <span className="text-xs text-gray-500 dark:text-gray-400">Window:</span>
                <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/70 p-0.5">
                  {[7, 14, 30].map((d) => {
                    const active = horizonDays === d;
                    return (
                      <button
                        key={d}
                        onClick={() => setHorizonDays(d)}
                        className={`px-2.5 py-1 text-xs rounded-md transition-colors flex items-center gap-1.5 ${
                          active
                            ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white font-semibold shadow-xs'
                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                        }`}
                      >
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#8B0000]" />}
                        {d} Days
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Responsive Main Container */}
        <main className="flex-1 w-full min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5 sm:space-y-6 pb-28 lg:pb-10">
          {isLoading ? (
            <SkeletonModelDetail />
          ) : isError ? (
            <div className="p-8 text-center bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl space-y-3">
              <AlertTriangle className="mx-auto text-gray-400" size={32} />
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                Unable to load predictions
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                Could not reach the analytics service. Please verify your connection and try again.
              </p>
              <button
                onClick={() => refetch()}
                className="px-4 py-2 bg-[#8B0000] text-white rounded-lg text-xs font-medium hover:opacity-90 transition"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* ======================================================== */}
              {/* TAB 1: ATTRITION RISK */}
              {/* ======================================================== */}
              {activeTab === 'attrition' && attrition && (
                <div className="space-y-5 sm:space-y-6">
                  {/* KPI Summary Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Evaluated Workforce
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {attrition.total_analyzed}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Active staff analyzed
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          High Risk
                        </span>
                        <span className="w-2 h-2 rounded-full bg-[#8B0000] shrink-0" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {attrition.high_risk_count}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        {attrition.total_analyzed > 0
                          ? `${Math.round((attrition.high_risk_count / attrition.total_analyzed) * 100)}% of workforce`
                          : 'Probability ≥ 60%'}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Medium Risk
                        </span>
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {attrition.medium_risk_count}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Watchlist (30%–59%)
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Low Risk
                        </span>
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {attrition.low_risk_count ??
                          Math.max(0, (attrition.total_analyzed || 0) - (attrition.high_risk_count || 0) - (attrition.medium_risk_count || 0))}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Stable (&lt;30% risk)
                      </div>
                    </div>
                  </div>

                  {/* Auto-Generated Insights */}
                  <InsightsSection insights={attrition.insights} />

                  {/* Top Risk Factors */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 min-w-0">
                    <div className="pb-3 border-b border-gray-100 dark:border-gray-800">
                      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Top Risk Factors
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Relative influence of each factor on attrition risk
                      </p>
                    </div>

                    <div className="h-56 sm:h-64 w-full min-w-0 mt-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          layout="vertical"
                          data={featureImportanceData}
                          margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} horizontal={false} />
                          <XAxis
                            type="number"
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            unit="%"
                            tickFormatter={(v) => `${Math.round(v)}`}
                          />
                          <YAxis
                            type="category"
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#475569' }}
                            width={140}
                          />
                          <Tooltip
                            formatter={(value: any) => [`${Number(value).toFixed(1)}%`, 'Weight']}
                            contentStyle={{
                              borderRadius: 8,
                              fontSize: 12,
                              borderColor: '#E2E8F0',
                            }}
                          />
                          <Bar dataKey="importance" radius={[0, 4, 4, 0]} maxBarSize={24}>
                            {featureImportanceData.map((_: any, index: number) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={
                                  index === 0
                                    ? BRAND_RED
                                    : index === 1
                                    ? '#334155'
                                    : '#94A3B8'
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Employee Risk Breakdown Table */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                          Employee Attrition Risk
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          Individual risk scores based on tenure, overtime, and attendance
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 sm:flex-initial min-w-[200px]">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Search employee or role..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-400"
                          />
                        </div>

                        <select
                          value={selectedHubFilter}
                          onChange={(e) => setSelectedHubFilter(e.target.value)}
                          className="py-1.5 px-2.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:outline-none"
                        >
                          <option value="all">All Hubs</option>
                          {uniqueHubs.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>

                        <select
                          value={selectedRiskFilter}
                          onChange={(e) => setSelectedRiskFilter(e.target.value)}
                          className="py-1.5 px-2.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:outline-none"
                        >
                          <option value="all">All Risks</option>
                          <option value="high">High Risk</option>
                          <option value="medium">Medium Risk</option>
                          <option value="low">Low Risk</option>
                        </select>
                      </div>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left min-w-[780px]">
                        <thead>
                          <tr className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400 font-medium text-xs border-b border-gray-200 dark:border-gray-800">
                            <th className="py-3 px-4">Employee</th>
                            <th className="py-3 px-4">Hub & Role</th>
                            <th className="py-3 px-3 whitespace-nowrap">Age / Tenure</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Overtime</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Attendance</th>
                            <th className="py-3 px-4 whitespace-nowrap">Risk Score</th>
                            <th className="py-3 px-4">Primary Factor</th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {paginatedEmployees.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-10 text-center text-gray-500 text-xs">
                                No matching employees found.
                              </td>
                            </tr>
                          ) : (
                            paginatedEmployees.map((emp: any) => {
                              const isHigh = emp.risk_level === 'High';
                              const isMed = emp.risk_level === 'Medium';
                              const pct = Number(emp.resignation_probability_pct || 0);
                              return (
                                <tr
                                  key={emp.employee_id}
                                  className="hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors"
                                >
                                  <td className="py-3 px-4">
                                    <div className="font-semibold text-gray-900 dark:text-gray-100">
                                      {emp.name}
                                    </div>
                                    <div className="text-[11px] text-gray-400 tabular-nums">
                                      {emp.code}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="text-gray-800 dark:text-gray-200 font-medium">
                                      {emp.hub || 'HQ'}
                                    </div>
                                    <div className="text-[11px] text-gray-500 dark:text-gray-400">
                                      {emp.role}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                                    <div className="text-gray-800 dark:text-gray-200">{emp.age} yrs</div>
                                    <div className="text-[11px] text-gray-500 dark:text-gray-400">
                                      {Number(emp.tenure_years || 0).toFixed(1)} yrs tenure
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap text-gray-700 dark:text-gray-300">
                                    {Number(emp.overtime_hours || 0).toFixed(1)}h
                                  </td>
                                  <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                                    <span
                                      className={
                                        emp.attendance_rate < 85
                                          ? 'font-semibold text-amber-700 dark:text-amber-400'
                                          : 'text-gray-700 dark:text-gray-300'
                                      }
                                    >
                                      {Number(emp.attendance_rate || 0).toFixed(1)}%
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-16 bg-gray-100 dark:bg-gray-800 h-1.5 rounded-full overflow-hidden shrink-0">
                                        <div
                                          className={`h-full rounded-full ${
                                            isHigh
                                              ? 'bg-[#8B0000]'
                                              : isMed
                                              ? 'bg-amber-500'
                                              : 'bg-emerald-600'
                                          }`}
                                          style={{ width: `${Math.min(100, pct)}%` }}
                                        />
                                      </div>
                                      <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums text-xs">
                                        {pct.toFixed(1)}%
                                      </span>
                                      <RiskPill level={`${emp.risk_level}`} />
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-xs text-gray-600 dark:text-gray-300">
                                    {emp.primary_factor}
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <button
                                      onClick={() => setSelectedEmployeeModal(emp)}
                                      className="px-2.5 py-1 text-xs rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-medium transition-colors"
                                    >
                                      Details
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {filteredEmployees.length > 0 && (
                      <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-gray-400">
                        <div>
                          Showing{' '}
                          <span className="font-medium text-gray-900 dark:text-gray-200">
                            {(currentPage - 1) * pageSize + 1}
                          </span>{' '}
                          to{' '}
                          <span className="font-medium text-gray-900 dark:text-gray-200">
                            {Math.min(currentPage * pageSize, filteredEmployees.length)}
                          </span>{' '}
                          of{' '}
                          <span className="font-medium text-gray-900 dark:text-gray-200">
                            {filteredEmployees.length}
                          </span>{' '}
                          employees
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                            disabled={currentPage === 1}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium transition disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <ChevronLeft size={14} />
                            Prev
                          </button>
                          <span className="px-2 tabular-nums font-medium text-gray-700 dark:text-gray-300">
                            {currentPage} / {totalPages}
                          </span>
                          <button
                            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                            disabled={currentPage === totalPages}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200 font-medium transition disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Next
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {attrition.academic_disclaimer && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 px-1">
                      Note: {attrition.academic_disclaimer}
                    </p>
                  )}
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 2: LEAVE FORECAST */}
              {/* ======================================================== */}
              {activeTab === 'leave' && leaveDemand && (
                <div className="space-y-5 sm:space-y-6">
                  {/* KPI Summary Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Forecast Window
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {leaveDemand.days_ahead || leaveDemand.horizon_days || horizonDays} Days
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Upcoming schedule range
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Expected Leaves
                        </span>
                        <span className="w-2 h-2 rounded-full bg-[#8B0000] shrink-0" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {leaveDemand.predicted_leave_requests ?? leaveDemand.total_predicted_leaves ?? 0}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Total across all hubs
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Peak Date
                      </div>
                      <div className="mt-1.5 text-lg sm:text-xl font-bold text-gray-900 dark:text-white tabular-nums truncate">
                        {peakDay ? `${peakDay.date}` : 'N/A'}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        {peakDay?.expected_leaves ?? peakDay?.predicted_leave_count ?? 0} expected requests
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Expected Range
                      </div>
                      <div className="mt-1.5 text-lg sm:text-xl font-bold text-gray-900 dark:text-white tabular-nums truncate">
                        {leaveDemand.expected_range_label || `${leaveDemand.expected_range_min ?? 0}–${leaveDemand.expected_range_max ?? 0}`}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        95% confidence interval
                      </div>
                    </div>
                  </div>

                  {/* Auto-Generated Insights */}
                  <InsightsSection insights={leaveDemand.insights} />

                  {/* Daily Leave Forecast Chart */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                      <div>
                        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                          Daily Leave Forecast
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          Projected daily leave volume based on recent requests and day-of-week trends
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                        <span className="w-3 h-0.5 bg-[#8B0000] rounded" />
                        <span>Expected Leaves</span>
                      </div>
                    </div>

                    <div className="h-64 sm:h-72 lg:h-80 w-full min-w-0 mt-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={dailyForecastData}
                          margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="colorExpectedCrimson" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={BRAND_RED} stopOpacity={0.16} />
                              <stop offset="95%" stopColor={BRAND_RED} stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 11, fill: '#64748B' }}
                            tickFormatter={(val) => {
                              const d = new Date(val);
                              return `${d.getMonth() + 1}/${d.getDate()}`;
                            }}
                          />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                return (
                                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-2 rounded-lg shadow-sm text-xs space-y-0.5">
                                    <div className="font-semibold text-gray-900 dark:text-gray-100">
                                      {data.date} {data.day_name ? `(${data.day_name})` : ''}
                                    </div>
                                    <div className="text-gray-600 dark:text-gray-300">
                                      Expected: <span className="font-semibold">{data.expected_leaves}</span> leaves
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="expected_leaves"
                            stroke={BRAND_RED}
                            strokeWidth={2}
                            fill="url(#colorExpectedCrimson)"
                            name="Expected Leaves"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Hub & Role Breakdown */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 min-w-0">
                      <div className="pb-3 border-b border-gray-100 dark:border-gray-800">
                        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                          Expected Leave by Hub
                        </h2>
                      </div>
                      <div className="h-64 sm:h-72 w-full min-w-0 mt-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={hubLeaveData}
                            margin={{ top: 10, right: 12, left: -16, bottom: 48 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                            <XAxis
                              dataKey="hub_name"
                              tick={{ fontSize: 10, fill: '#64748B' }}
                              angle={-30}
                              textAnchor="end"
                              interval={0}
                              tickFormatter={(v) => formatShortLabel(String(v), 16)}
                            />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, borderColor: '#E2E8F0' }} />
                            <Bar
                              dataKey="predicted_leaves"
                              fill="#334155"
                              radius={[4, 4, 0, 0]}
                              maxBarSize={36}
                              name="Expected Leaves"
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 min-w-0">
                      <div className="pb-3 border-b border-gray-100 dark:border-gray-800">
                        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                          Expected Leave by Role
                        </h2>
                      </div>
                      <div className="h-64 sm:h-72 w-full min-w-0 mt-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={roleLeaveData}
                            margin={{ top: 10, right: 12, left: -12, bottom: 40 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                            <XAxis
                              dataKey="role"
                              tick={{ fontSize: 10, fill: '#64748B' }}
                              angle={-20}
                              textAnchor="end"
                              interval={0}
                              tickFormatter={(v) => formatShortLabel(String(v), 18)}
                            />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12, borderColor: '#E2E8F0' }} />
                            <Bar
                              dataKey="predicted_leaves"
                              fill={BRAND_RED}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={52}
                              name="Expected Leaves"
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  {/* Operational Drivers */}
                  {leaveDemand.key_drivers?.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                      {leaveDemand.key_drivers.map((driver: any, i: number) => (
                        <div
                          key={i}
                          className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 space-y-1"
                        >
                          <div className="text-xs font-semibold text-gray-900 dark:text-white">
                            {driver.factor}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                            {driver.impact}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {leaveDemand.academic_disclaimer && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 px-1">
                      Note: {leaveDemand.academic_disclaimer}
                    </p>
                  )}
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 3: STAFFING BALANCE */}
              {/* ======================================================== */}
              {activeTab === 'workforce' && staffingRisk && (
                <div className="space-y-5 sm:space-y-6">
                  {/* Summary Stat Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Active Staff
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {staffingRisk.total_active_workers}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Across all active hubs
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Projected Absences
                        </span>
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {staffingRisk.total_predicted_leave}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        +{staffingRisk.total_predicted_attrition} expected attritions
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Available Headcount
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {staffingRisk.total_estimated_available}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        Effective staff count
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Resource Gap
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            staffingRisk.total_staffing_gap < 0 ? 'bg-[#8B0000]' : 'bg-emerald-600'
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {staffingRisk.total_staffing_gap > 0
                          ? `+${staffingRisk.total_staffing_gap}`
                          : staffingRisk.total_staffing_gap}
                      </div>
                      <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                        {staffingRisk.total_staffing_gap < 0 ? 'Net deficit' : 'Surplus buffer'}
                      </div>
                    </div>
                  </div>

                  {/* Auto-Generated Insights */}
                  <InsightsSection insights={staffingRisk.insights} />

                  {/* Hub-by-Hub Staffing Table */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-800">
                      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Hub Staffing Breakdown
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Available vs. required headcount by delivery center
                      </p>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left min-w-[760px]">
                        <thead>
                          <tr className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400 font-medium text-xs border-b border-gray-200 dark:border-gray-800">
                            <th className="py-3 px-4">Hub Name</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Active</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Leaves</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Attrition</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Available</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Required</th>
                            <th className="py-3 px-4 text-center whitespace-nowrap">Net Gap</th>
                            <th className="py-3 px-4">Status & Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {staffingRisk.hub_records?.map((record: any, idx: number) => {
                            const isShortage = record.staffing_gap < 0;
                            const statusLabel = record.risk_level || record.status || 'Balanced';
                            const isCritical =
                              record.status === 'Critical Shortage' ||
                              String(statusLabel).toLowerCase().includes('critical');
                            return (
                              <tr
                                key={idx}
                                className={`hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors ${
                                  isCritical ? 'border-l-2 border-l-[#8B0000]' : ''
                                }`}
                              >
                                <td className="py-3 px-4 font-semibold text-gray-900 dark:text-gray-100">
                                  {record.hub_name || record.hub || 'Delivery Center'}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-gray-700 dark:text-gray-300">
                                  {record.current_active ?? record.active_workers ?? 0}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-gray-600 dark:text-gray-400">
                                  -{record.predicted_leave}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-gray-600 dark:text-gray-400">
                                  -{record.predicted_attrition}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums font-semibold text-gray-900 dark:text-white">
                                  {record.estimated_available}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-gray-500 dark:text-gray-400">
                                  {record.required_workers}
                                </td>
                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md tabular-nums font-semibold text-xs ${
                                      isShortage
                                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-700'
                                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                                    }`}
                                  >
                                    {record.staffing_gap > 0 ? `+${record.staffing_gap}` : record.staffing_gap}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex flex-col gap-1">
                                    <div>
                                      <RiskPill level={statusLabel} />
                                    </div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400">
                                      {record.action_recommendation ||
                                        record.recommended_action ||
                                        'Staffing meets operational baseline.'}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Staffing Risk Matrix */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Staffing Risk Matrix
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Leave demand vs. delivery workload scenarios
                      </p>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm border border-gray-200 dark:border-gray-800 text-center min-w-[460px]">
                        <thead>
                          <tr className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-medium text-xs">
                            <th className="p-3 border border-gray-200 dark:border-gray-800 text-left">
                              Leave Demand \ Workload
                            </th>
                            <th className="p-3 border border-gray-200 dark:border-gray-800">Low Workload</th>
                            <th className="p-3 border border-gray-200 dark:border-gray-800">Medium Workload</th>
                            <th className="p-3 border border-gray-200 dark:border-gray-800">High Workload</th>
                          </tr>
                        </thead>
                        <tbody>
                          {['Low', 'Medium', 'High'].map((leaveLevel) => (
                            <tr key={leaveLevel}>
                              <td className="p-3 font-semibold text-left bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300">
                                {leaveLevel} Leave
                              </td>
                              {['Low', 'Medium', 'High'].map((workloadLevel) => {
                                const cell = staffingRisk.matrix_cells?.find(
                                  (c: any) => c.leave_demand === leaveLevel && c.workload === workloadLevel
                                );
                                const isActive = cell?.active_case;
                                const isCrit = cell?.risk?.includes('Critical');
                                const isHigh = cell?.risk?.includes('High');
                                const isMed = cell?.risk?.includes('Medium');
                                return (
                                  <td
                                    key={workloadLevel}
                                    className={`p-3 border border-gray-200 dark:border-gray-800 font-medium transition-colors ${
                                      isActive ? 'ring-2 ring-[#8B0000] ring-inset font-semibold' : ''
                                    } ${
                                      isCrit
                                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                                        : isHigh
                                        ? 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300'
                                        : isMed
                                        ? 'bg-yellow-50/50 dark:bg-yellow-950/20 text-yellow-800 dark:text-yellow-300'
                                        : 'bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                                    }`}
                                  >
                                    <div className="flex flex-col items-center gap-1">
                                      <span className="inline-flex items-center gap-1.5">
                                        {isCrit && <span className="w-1.5 h-1.5 rounded-full bg-[#8B0000]" />}
                                        {cell?.risk || 'Balanced'}
                                      </span>
                                      {isActive && (
                                        <span className="text-[10px] bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-2 py-0.5 rounded font-medium">
                                          Current
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {staffingRisk.academic_disclaimer && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 px-1">
                      Note: {staffingRisk.academic_disclaimer}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Employee Prediction Detail Modal */}
      {selectedEmployeeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100 dark:border-gray-800">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {selectedEmployeeModal.name}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {selectedEmployeeModal.code} · {selectedEmployeeModal.role} ({selectedEmployeeModal.hub})
                </p>
              </div>
              <button
                onClick={() => setSelectedEmployeeModal(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <div>
                <div className="text-xs text-gray-500 dark:text-gray-400">Resignation Probability</div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums mt-0.5">
                  {selectedEmployeeModal.resignation_probability_pct}%
                </div>
              </div>
              <RiskPill level={`${selectedEmployeeModal.risk_level} Risk`} />
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Contributing Factors
              </h4>
              <div className="space-y-2">
                {selectedEmployeeModal.top_contributing_factors?.map((factor: any, i: number) => {
                  const isInc = factor.direction === 'Increases Risk';
                  return (
                    <div
                      key={i}
                      className="p-3 rounded-lg border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 flex justify-between items-center text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isInc ? (
                          <span className="w-2 h-2 rounded-full bg-[#8B0000] shrink-0" />
                        ) : (
                          <Check size={13} className="text-emerald-600 shrink-0" />
                        )}
                        <span className="font-medium text-gray-800 dark:text-gray-200 truncate">
                          {factor.factor}
                        </span>
                      </div>
                      <span
                        className={`tabular-nums font-semibold shrink-0 ml-3 ${
                          isInc ? 'text-gray-900 dark:text-gray-100' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {factor.contribution > 0 ? `+${factor.contribution}%` : `${factor.contribution}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex justify-end">
              <button
                onClick={() => setSelectedEmployeeModal(null)}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-lg text-xs font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PredictionsPage;
