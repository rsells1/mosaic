import { useQuery } from '@tanstack/react-query';
import { invoke } from '@/lib/api';

export function useAccount() {
  return useQuery({
    queryKey: ['account'],
    queryFn: () => invoke('getAccount'),
    staleTime: 15000,
  });
}