import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function LeagueSettingsPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['league', leagueId],
    queryFn: () => apiRequest<{ success: boolean; data: Record<string, unknown> }>(`/leagues/${leagueId}`),
    enabled: Boolean(leagueId),
  });

  const [form, setForm] = useState({
    name: '',
    organizerName: '',
    contactEmail: '',
    contactPhone: '',
    city: '',
    season: '',
    description: '',
    maxTeams: 8,
    maxPlayers: 160,
  });

  useEffect(() => {
    if (data?.data) {
      const l = data.data;
      setForm({
        name: String(l.name ?? ''),
        organizerName: String(l.organizerName ?? ''),
        contactEmail: String(l.contactEmail ?? ''),
        contactPhone: String(l.contactPhone ?? ''),
        city: String(l.city ?? ''),
        season: String(l.season ?? ''),
        description: String(l.description ?? ''),
        maxTeams: Number(l.maxTeams ?? 8),
        maxPlayers: Number(l.maxPlayers ?? 160),
      });
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      apiRequest(`/leagues/${leagueId}`, {
        method: 'PATCH',
        json: form,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['league', leagueId] });
      toast.success('League settings saved');
      navigate(`/leagues/${leagueId}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  return (
    <AppShell>
      <div className="max-w-2xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">League Settings</h1>
        <Card>
          <CardHeader>
            <CardTitle>General Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate();
              }}
              className="space-y-4"
            >
              <Input
                label="League Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="City"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
                <Input
                  label="Season"
                  required
                  value={form.season}
                  onChange={(e) => setForm({ ...form, season: e.target.value })}
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Organizer Name"
                  required
                  value={form.organizerName}
                  onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
                />
                <Input
                  label="Contact Email"
                  type="email"
                  required
                  value={form.contactEmail}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                />
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <Input
                  label="Phone"
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                />
                <Input
                  label="Max Teams"
                  type="number"
                  value={form.maxTeams}
                  onChange={(e) => setForm({ ...form, maxTeams: Number(e.target.value) })}
                />
                <Input
                  label="Max Players"
                  type="number"
                  value={form.maxPlayers}
                  onChange={(e) => setForm({ ...form, maxPlayers: Number(e.target.value) })}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending ? 'Saving...' : 'Save Settings'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/leagues/${leagueId}`)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
