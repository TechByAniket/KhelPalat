import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { Plus, Download, Search, Trash2, Eye, Tag, ClipboardPaste } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest, getAuthToken } from '@/lib/api';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { PlayerAuctionCard, PlayerDto } from '@/components/players/PlayerAuctionCard';

interface CategoryDto {
  id: string;
  name: string;
  color: string;
  basePrice: number;
  _count?: { players: number };
}

export function PlayersPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const queryClient = useQueryClient();

  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [previewPlayer, setPreviewPlayer] = useState<PlayerDto | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [csvText, setCsvText] = useState('Name,Role,BasePrice,City\nVirat Local,Batsman,1500,Andheri');

  const [newPlayer, setNewPlayer] = useState({
    name: '',
    role: 'BATSMAN',
    categoryId: '',
    basePrice: 500,
    city: '',
    age: '',
    battingStyle: 'Right-Hand Bat',
    bowlingStyle: '',
    matches: '',
    runs: '',
    wickets: '',
    strikeRate: '',
  });

  const [newCat, setNewCat] = useState({ name: '', basePrice: 1000, color: '#F97316' });

  const playersQuery = useQuery({
    queryKey: ['players', leagueId, q, roleFilter, statusFilter, categoryFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('categoryId', categoryFilter);
      return apiRequest<{ success: boolean; data: PlayerDto[] }>(
        `/leagues/${leagueId}/players?${params.toString()}`
      );
    },
    enabled: Boolean(leagueId),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', leagueId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: CategoryDto[] }>(`/leagues/${leagueId}/categories`),
    enabled: Boolean(leagueId),
  });

  const addPlayerMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/leagues/${leagueId}/players`, {
        method: 'POST',
        json: {
          name: newPlayer.name,
          role: newPlayer.role,
          categoryId: newPlayer.categoryId || null,
          basePrice: Number(newPlayer.basePrice),
          city: newPlayer.city || null,
          age: newPlayer.age ? Number(newPlayer.age) : null,
          battingStyle: newPlayer.battingStyle || null,
          bowlingStyle: newPlayer.bowlingStyle || null,
          statistics:
            newPlayer.matches || newPlayer.runs || newPlayer.wickets || newPlayer.strikeRate
              ? {
                  matches: newPlayer.matches ? Number(newPlayer.matches) : null,
                  runs: newPlayer.runs ? Number(newPlayer.runs) : null,
                  wickets: newPlayer.wickets ? Number(newPlayer.wickets) : null,
                  strikeRate: newPlayer.strikeRate ? Number(newPlayer.strikeRate) : null,
                }
              : undefined,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['players', leagueId] });
      setShowAddForm(false);
      setNewPlayer({
        name: '',
        role: 'BATSMAN',
        categoryId: '',
        basePrice: 500,
        city: '',
        age: '',
        battingStyle: 'Right-Hand Bat',
        bowlingStyle: '',
        matches: '',
        runs: '',
        wickets: '',
        strikeRate: '',
      });
      toast.success('Player added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add player'),
  });

  const deletePlayerMutation = useMutation({
    mutationFn: (playerId: string) =>
      apiRequest(`/leagues/${leagueId}/players/${playerId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['players', leagueId] });
      toast.success('Player deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const addCatMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/leagues/${leagueId}/categories`, {
        method: 'POST',
        json: newCat,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories', leagueId] });
      setNewCat({ name: '', basePrice: 1000, color: '#F97316' });
      toast.success('Category added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add category'),
  });

  const handleBulkPasteImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leagueId || !csvText.trim()) return;
    try {
      const wb = XLSX.read(csvText.trim(), { type: 'string' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rows.length === 0) {
        toast.error('No rows detected in pasted CSV');
        return;
      }
      const res = await apiRequest<{
        success: boolean;
        data: { importedCount: number; skipped: { name: string; reason: string }[] };
      }>(`/leagues/${leagueId}/players/import`, {
        method: 'POST',
        json: { rows },
      });
      queryClient.invalidateQueries({ queryKey: ['players', leagueId] });
      setShowBulkPaste(false);
      toast.success(
        `Imported ${res.data.importedCount} players${
          res.data.skipped.length ? ` (${res.data.skipped.length} skipped)` : ''
        }`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk import failed');
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    const base = import.meta.env.VITE_API_URL || '/api';
    const token = getAuthToken();
    const res = await fetch(`${base}/leagues/${leagueId}/players/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khelpalat-players.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const players = playersQuery.data?.data ?? [];
  const categories = categoriesQuery.data?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Player Registry</h1>
            <p className="text-sm text-slate-500">
              Add players, manage categories, bulk import CSV/Excel, and preview auction cards.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowCategories(!showCategories)}>
              <Tag className="h-4 w-4" /> Categories
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowBulkPaste(!showBulkPaste)}>
              <ClipboardPaste className="h-4 w-4" /> Paste CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <Download className="h-4 w-4" /> Export
            </Button>
            <Button size="sm" onClick={() => setShowAddForm(!showAddForm)}>
              <Plus className="h-4 w-4" /> Add Player
            </Button>
          </div>
        </div>

        {/* Bulk Paste CSV */}
        {showBulkPaste && (
          <Card>
            <CardHeader>
              <CardTitle>Bulk Import Players (Paste CSV)</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleBulkPasteImport} className="space-y-3">
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-brand-orange focus:outline-none focus:ring-2 focus:ring-brand-orange/20"
                  placeholder="Name,Role,BasePrice,City,Matches,Runs,Wickets"
                />
                <div className="flex gap-2">
                  <Button type="submit">Import Rows</Button>
                  <Button type="button" variant="outline" onClick={() => setShowBulkPaste(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Categories Manager */}
        {showCategories && (
          <Card>
            <CardHeader>
              <CardTitle>Configurable Player Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium"
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.name} • {formatINR(c.basePrice)} ({c._count?.players ?? 0})
                  </span>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addCatMutation.mutate();
                }}
                className="grid sm:grid-cols-4 gap-3 items-end"
              >
                <Input
                  label="Category Name"
                  required
                  value={newCat.name}
                  onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                  placeholder="Icon Players"
                />
                <Input
                  label="Default Base Price (₹)"
                  type="number"
                  required
                  value={newCat.basePrice}
                  onChange={(e) => setNewCat({ ...newCat, basePrice: Number(e.target.value) })}
                />
                <Input
                  label="Badge Color"
                  type="color"
                  value={newCat.color}
                  onChange={(e) => setNewCat({ ...newCat, color: e.target.value })}
                />
                <Button type="submit" disabled={addCatMutation.isPending}>
                  Add Category
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Add Player Form */}
        {showAddForm && (
          <Card>
            <CardHeader>
              <CardTitle>Register Player</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addPlayerMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="grid sm:grid-cols-3 gap-4">
                  <Input
                    label="Player Name *"
                    required
                    value={newPlayer.name}
                    onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })}
                  />
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">Role *</label>
                    <select
                      value={newPlayer.role}
                      onChange={(e) => setNewPlayer({ ...newPlayer, role: e.target.value })}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="BATSMAN">Batsman</option>
                      <option value="BOWLER">Bowler</option>
                      <option value="ALL_ROUNDER">All-Rounder</option>
                      <option value="WICKETKEEPER">Wicketkeeper</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">Category</label>
                    <select
                      value={newPlayer.categoryId}
                      onChange={(e) => {
                        const cat = categories.find((c) => c.id === e.target.value);
                        setNewPlayer({
                          ...newPlayer,
                          categoryId: e.target.value,
                          basePrice: cat ? cat.basePrice : newPlayer.basePrice,
                        });
                      }}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatINR(c.basePrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-4 gap-4">
                  <Input
                    label="Base Price (₹) *"
                    type="number"
                    required
                    value={newPlayer.basePrice}
                    onChange={(e) =>
                      setNewPlayer({ ...newPlayer, basePrice: Number(e.target.value) })
                    }
                  />
                  <Input
                    label="City / Area"
                    value={newPlayer.city}
                    onChange={(e) => setNewPlayer({ ...newPlayer, city: e.target.value })}
                  />
                  <Input
                    label="Age"
                    type="number"
                    value={newPlayer.age}
                    onChange={(e) => setNewPlayer({ ...newPlayer, age: e.target.value })}
                  />
                  <Input
                    label="Batting Style"
                    value={newPlayer.battingStyle}
                    onChange={(e) => setNewPlayer({ ...newPlayer, battingStyle: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <Input
                    label="Matches (Optional)"
                    type="number"
                    value={newPlayer.matches}
                    onChange={(e) => setNewPlayer({ ...newPlayer, matches: e.target.value })}
                    placeholder="000 if blank"
                  />
                  <Input
                    label="Runs (Optional)"
                    type="number"
                    value={newPlayer.runs}
                    onChange={(e) => setNewPlayer({ ...newPlayer, runs: e.target.value })}
                  />
                  <Input
                    label="Wickets (Optional)"
                    type="number"
                    value={newPlayer.wickets}
                    onChange={(e) => setNewPlayer({ ...newPlayer, wickets: e.target.value })}
                  />
                  <Input
                    label="Strike Rate (Optional)"
                    type="number"
                    step="0.01"
                    value={newPlayer.strikeRate}
                    onChange={(e) => setNewPlayer({ ...newPlayer, strikeRate: e.target.value })}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={addPlayerMutation.isPending}>
                    Save Player
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card>
          <CardContent className="pt-5 grid sm:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search player or city..."
                className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Roles</option>
              <option value="BATSMAN">Batsman</option>
              <option value="BOWLER">Bowler</option>
              <option value="ALL_ROUNDER">All-Rounder</option>
              <option value="WICKETKEEPER">Wicketkeeper</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="SOLD">SOLD</option>
              <option value="UNSOLD">UNSOLD</option>
            </select>
          </CardContent>
        </Card>

        {previewPlayer && (
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold text-slate-700">Auction Card Preview</h3>
              <Button size="sm" variant="ghost" onClick={() => setPreviewPlayer(null)}>
                Close Preview
              </Button>
            </div>
            <PlayerAuctionCard player={previewPlayer} />
          </div>
        )}

        {/* Players Table */}
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Player</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 pr-4">Stats (M / R / W)</th>
                    <th className="py-2 pr-4">Base Price</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {players.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.city || '—'}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium">{p.role.replace('_', ' ')}</td>
                      <td className="py-3 pr-4">
                        {p.category ? (
                          <span
                            className="inline-block rounded-full px-2 py-0.5 text-xs font-semibold text-white"
                            style={{ backgroundColor: p.category.color }}
                          >
                            {p.category.name}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums">
                        {p.formattedStats.matches} / {p.formattedStats.runs} / {p.formattedStats.wickets}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold tabular-nums">
                        {formatINR(p.basePrice)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            p.auctionStatus === 'SOLD'
                              ? 'emerald'
                              : p.auctionStatus === 'UNSOLD'
                              ? 'red'
                              : 'neutral'
                          }
                        >
                          {p.auctionStatus}
                        </Badge>
                      </td>
                      <td className="py-3 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => setPreviewPlayer(p)}
                          className="p-1.5 text-slate-500 hover:text-brand-orange"
                          title="Preview Auction Card"
                        >
                          <Eye className="h-4 w-4 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete ${p.name}?`)) {
                              deletePlayerMutation.mutate(p.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          title="Delete Player"
                        >
                          <Trash2 className="h-4 w-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {players.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No players match your filters yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
