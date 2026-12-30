import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import { api } from '../../lib/api';
import { getAvailableTimezones } from '../../lib/format';
import { useGeneralSettings } from '../../lib/hooks';
import { queryKeys } from '../../lib/query-keys';
import { toast } from '../../stores/toast-store';
import { ErrorState, LoadingState } from '../StateViews';

export function GeneralPanel() {
  const queryClient = useQueryClient();
  const generalQuery = useGeneralSettings();
  const [timezone, setTimezone] = useState('');

  useEffect(() => {
    if (generalQuery.data?.timezone) {
      setTimezone(generalQuery.data.timezone);
    }
  }, [generalQuery.data?.timezone]);

  const saveMutation = useMutation({
    mutationFn: () => api.settings.updateGeneral({ timezone: timezone.trim() }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.generalSettings }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stats }),
        queryClient.invalidateQueries({ queryKey: queryKeys.entries }),
      ]);
      toast.success('通用设置已保存', '“今天”、去年今日与年度热力图将按新时区计算');
    },
    onError: (error: unknown) => {
      toast.error('保存时区失败', getApiErrorMessage(error));
    },
  });

  if (generalQuery.isLoading) return <LoadingState compact label="正在读取通用设置…" />;
  if (generalQuery.isError) {
    return (
      <ErrorState
        title="通用设置读取失败"
        message={getApiErrorMessage(generalQuery.error)}
        onRetry={() => void generalQuery.refetch()}
      />
    );
  }

  const zones = getAvailableTimezones();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        saveMutation.mutate();
      }}
    >
      <label className="field sm:max-w-md">
        <span className="field-label">时区（IANA）</span>
        <input
          className="input"
          list="timezone-options"
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          placeholder="Asia/Shanghai"
          autoComplete="off"
        />
        <datalist id="timezone-options">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <span className="field-hint">
          影响“今天”的默认日期、去年今日的日期计算与年度统计。日记日期本身以纯日期（YYYY-MM-DD）保存，不会因时区换算而偏移。
        </span>
      </label>

      <div>
        <button type="submit" className="btn btn-primary" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
          {saveMutation.isPending ? '保存中…' : '保存时区设置'}
        </button>
      </div>
    </form>
  );
}
