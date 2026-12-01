import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, ArrowRight, Shield } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface TeamItem {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  ownerName: string;
  initialPurse: number;
  remainingPurse: number;
  maxSquadSize: number;
  minSquadSize: number;
  acquiredCount: number;
  amountSpent: number;
  remainingSlots: number;
}

export function TeamsPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    email: string;
    temporaryPassword: string | null;
  } | null>(null);

  const [form, setForm] = useState({
    name: '',
    shortCode: '',
    primaryColor: '#0F172A',
    secondaryColor: '#F97316',
    ownerName: '',
    ownerEmail: '',
    contactNumber: '',
    ownerPassword: '',
    initialPurse: 100000,
    minSquadSize: 11,
    maxSquadSize: 15,
  });

  const teamsQuery = useQuery({
    queryKey: ['teams', leagueId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: TeamItem[] }>(`/leagues/${leagueId}/teams`),
    enabled: Boolean(leagueId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        success: boolean;
        data: {
          team: TeamItem;
          ownerCredentials: { email: string; temporaryPassword: string | null };
        };
      }>(`/leagues/${leagueId}/teams`, {
        method: 'POST',
        json: {
          ...form,
          ownerPassword: form.ownerPassword || undefined,
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['teams', leagueId] });
      setCreatedCreds(res.data.ownerCredentials);
      setShowCreate(false);
      setForm({
        name: '',
        shortCode: '',
        primaryColor: '#0F172A',
        secondaryColor: '#F97316',
        ownerName: '',
        ownerEmail: '',
        contactNumber: '',
        ownerPassword: '',
        initialPurse: 100000,
        minSquadSize: 11,
        maxSquadSize: 15,
      });
      toast.success('Team & owner account ready');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create team'),
  });

  const teams = teamsQuery.data?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Teams &amp; Purses</h1>
            <p className="text-sm text-slate-500">
              Create franchises, provision independent owner logins, and monitor budgets.
            </p>
          </div>
          <Button onClick={() => setShowCreate(!showCreate)}>
            <Plus className="h-4 w-4" /> Create Team
          </Button>
        </div>

        {createdCreds && (
          <Card className="border-emerald-200 bg-emerald-50">
            <CardContent className="pt-5 text-sm text-emerald-900">
              <p className="font-semibold">Team Owner Login Created</p>
              <p className="font-mono text-xs mt-1">
                Email: {createdCreds.email}
                {createdCreds.temporaryPassword
                  ? ` | Password: ${createdCreds.temporaryPassword}`
                  : ' (Linked to existing user account)'}
              </p>
            </CardContent>
          </Card>
        )}

        {showCreate && (
          <Card>
            <CardHeader>
              <CardTitle>New Team &amp; Owner Setup</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="grid sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <Input
                      label="Team Name *"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Bandra Blazers"
                    />
                  </div>
                  <Input
                    label="Short Code *"
                    required
                    maxLength={6}
                    value={form.shortCode}
                    onChange={(e) => setForm({ ...form, shortCode: e.target.value.toUpperCase() })}
                    placeholder="BBZ"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Primary"
                      type="color"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    />
                    <Input
                      label="Accent"
                      type="color"
                      value={form.secondaryColor}
                      onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <Input
                    label="Owner Name *"
                    required
                    value={form.ownerName}
                    onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  />
                  <Input
                    label="Owner Email *"
                    type="email"
                    required
                    value={form.ownerEmail}
                    onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  />
                  <Input
                    label="Initial Password (Optional)"
                    type="password"
                    value={form.ownerPassword}
                    onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                    placeholder="Auto-generated if blank"
                  />
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <Input
                    label="Initial Purse (₹)"
                    type="number"
                    required
                    value={form.initialPurse}
                    onChange={(e) => setForm({ ...form, initialPurse: Number(e.target.value) })}
                  />
                  <Input
                    label="Min Squad Size"
                    type="number"
                    required
                    value={form.minSquadSize}
                    onChange={(e) => setForm({ ...form, minSquadSize: Number(e.target.value) })}
                  />
                  <Input
                    label="Max Squad Size"
                    type="number"
                    required
                    value={form.maxSquadSize}
                    onChange={(e) => setForm({ ...form, maxSquadSize: Number(e.target.value) })}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={createMutation.isPending}>
                    Create Team
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {teams.map((team) => {
            const pctSpent = Math.min(
              100,
              Math.round((team.amountSpent / Math.max(1, team.initialPurse)) * 100)
            );
            return (
              <Card key={team.id} className="overflow-hidden">
                <div
                  className="h-2 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${team.primaryColor}, ${team.secondaryColor})`,
                  }}
                />
                <CardContent className="pt-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="h-11 w-11 rounded-xl flex items-center justify-center font-display text-sm font-bold text-white"
                        style={{ backgroundColor: team.primaryColor }}
                      >
                        {team.shortCode}
                      </div>
                      <div>
                        <h3 className="font-display font-bold text-slate-900">{team.name}</h3>
                        <p className="text-xs text-slate-500">Owner: {team.ownerName}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <p className="text-slate-500">Remaining Purse</p>
                      <p className="font-mono text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                        {formatINR(team.remainingPurse)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <p className="text-slate-500">Squad Slots</p>
                      <p className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {team.acquiredCount} / {team.maxSquadSize}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>Spent: {formatINR(team.amountSpent)}</span>
                      <span>{pctSpent}% used</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pctSpent}%`,
                          backgroundColor: team.secondaryColor,
                        }}
                      />
                    </div>
                  </div>

                  <Link to={`/leagues/${leagueId}/teams/${team.id}`} className="block">
                    <Button variant="outline" className="w-full justify-between">
                      Team Dashboard <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}

          {teams.length === 0 && (
            <Card className="col-span-full">
              <CardContent className="py-12 text-center text-slate-500 space-y-2">
                <Shield className="h-8 w-8 mx-auto text-slate-400" />
                <p>No teams created in this league yet.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
