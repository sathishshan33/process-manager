import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useSystemDetails() {
  return useQuery({
    queryKey: ['system', 'details'],
    queryFn: api.system,
    refetchInterval: 2_000,
    staleTime: 1_000,
  });
}
