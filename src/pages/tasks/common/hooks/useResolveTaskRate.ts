/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useQueryClient } from '@tanstack/react-query';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { useClientResolver } from '$app/common/hooks/clients/useClientResolver';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { Client } from '$app/common/interfaces/client';
import { Company } from '$app/common/interfaces/company.interface';
import { GroupSettings } from '$app/common/interfaces/group-settings';
import { Project } from '$app/common/interfaces/project';
import { Task } from '$app/common/interfaces/task';
import { useGroupSettingsQuery } from '$app/common/queries/group-settings';

export function resolveTaskRate(
  task: Pick<Partial<Task>, 'rate' | 'project' | 'client'>,
  company: Company | undefined,
  groupSettings?: GroupSettings[],
  clientOverride?: Client,
  projectOverride?: Project
): number {
  const project = task.project ?? projectOverride;
  const client = task.client ?? clientOverride;
  const group =
    client?.group_settings ??
    groupSettings?.find(({ id }) => id === client?.group_settings_id);

  const rate = [
    task.rate,
    project?.task_rate,
    client?.settings?.default_task_rate,
    group?.settings?.default_task_rate,
    company?.settings?.default_task_rate,
  ].find((value) => Number(value) > 0);

  return Number(rate ?? 0);
}

export function useResolveTaskRate() {
  const company = useCurrentCompany();

  const { data: groupSettings } = useGroupSettingsQuery({ perPage: 1000 });

  return (client: Client) =>
    resolveTaskRate({ client }, company, groupSettings);
}

export function useResolveTaskBillingRate() {
  const company = useCurrentCompany();
  const queryClient = useQueryClient();
  const clientResolver = useClientResolver();

  const { data: groupSettings } = useGroupSettingsQuery({ perPage: 1000 });

  return async (tasks: Task[]): Promise<Map<string, number>> => {
    const rates = new Map<string, number>();
    const unresolved = tasks.filter((task) => !(Number(task.rate) > 0));

    if (!unresolved.length) {
      tasks.forEach((task) => rates.set(task.id, Number(task.rate ?? 0)));
      return rates;
    }

    const missingProjectIds = Array.from(
      new Set(
        unresolved
          .filter((task) => task.project_id && !task.project)
          .map((task) => task.project_id)
      )
    );

    const missingClientIds = Array.from(
      new Set(
        unresolved
          .filter((task) => task.client_id && !task.client)
          .map((task) => task.client_id)
      )
    );

    const [projects, clients] = await Promise.all([
      Promise.all(
        missingProjectIds.map(async (id) => {
          const project = await queryClient
            .fetchQuery<Project>({
              queryKey: ['/api/v1/projects', id],
              queryFn: () =>
                request(
                  'GET',
                  endpoint('/api/v1/projects/:id?include=client', { id }),
                  {},
                  { skipIntercept: true }
                ).then((response) => response.data.data),
              staleTime: Infinity,
            })
            .catch(() => undefined);

          return [id, project] as const;
        })
      ),
      Promise.all(
        missingClientIds.map(async (id) => {
          const client = await clientResolver.find(id).catch(() => undefined);

          return [id, client] as const;
        })
      ),
    ]);

    const projectMap = new Map(projects);
    const clientMap = new Map(clients);

    tasks.forEach((task) => {
      rates.set(
        task.id,
        resolveTaskRate(
          task,
          company,
          groupSettings,
          clientMap.get(task.client_id),
          projectMap.get(task.project_id)
        )
      );
    });

    return rates;
  };
}
