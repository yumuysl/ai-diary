import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CategoryStatsResponse } from '@ai-diary/shared';

interface CategoryPieChartProps {
  stats: CategoryStatsResponse;
}

export function CategoryPieChart({ stats }: CategoryPieChartProps) {
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(220px,300px)] md:items-center">
      <div className="pie-wrap" aria-hidden="true">
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie
              data={stats.items}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={104}
              paddingAngle={stats.items.length > 1 ? 2 : 0}
              stroke="var(--surface-solid)"
              strokeWidth={2}
            >
              {stats.items.map((item) => (
                <Cell key={item.categoryId} fill={item.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [`${String(value)} 篇`, String(name)]}
              contentStyle={{
                background: 'var(--surface-solid)',
                border: '2px solid var(--border-strong)',
                borderRadius: 6,
                color: 'var(--text)',
                fontSize: 13,
                boxShadow: '3px 3px 0 var(--shadow)',
              }}
              itemStyle={{ color: 'var(--text)' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pie-center">
          <strong>{stats.total}</strong>
          <span>篇日记</span>
        </div>
      </div>

      <div>
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">分类统计明细</caption>
          <thead>
            <tr style={{ color: 'var(--text-dim)' }}>
              <th scope="col" className="pb-2 font-semibold">
                分类
              </th>
              <th scope="col" className="pb-2 text-right font-semibold">
                篇数
              </th>
              <th scope="col" className="pb-2 text-right font-semibold">
                占比
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.items.map((item) => (
              <tr key={item.categoryId} style={{ borderTop: '1px dashed var(--border)' }}>
                <td className="py-2 pr-2">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 flex-none rounded-full"
                      style={{ background: item.color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{item.name}</span>
                  </span>
                </td>
                <td className="mono py-2 text-right">{item.count}</td>
                <td className="mono py-2 text-right" style={{ color: 'var(--text-muted)' }}>
                  {item.percentage.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
