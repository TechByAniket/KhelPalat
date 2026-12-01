import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function CreateLeagueWizardPage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    city: 'Mumbai',
    season: '2026',
    description: '',
    logoUrl: '',
    bannerUrl: '',
    organizerName: user?.name || '',
    contactEmail: user?.email || '',
    contactPhone: user?.phone || '',
    auctionDate: '',
    auctionTime: '18:00',
    maxTeams: 8,
    maxPlayers: 160,
    defaultPurse: 100000,
    minBasePrice: 500,
    minSquadSize: 11,
    maxSquadSize: 15,
    timerDurationSec: 30,
    enablePublicDisplay: true,
  });

  const update = (key: keyof typeof form, value: string | number | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; data: { id: string } }>('/leagues', {
        method: 'POST',
        json: {
          ...form,
          slug: form.slug.trim() || undefined,
          logoUrl: form.logoUrl.trim() || null,
          bannerUrl: form.bannerUrl.trim() || null,
          auctionDate: form.auctionDate || null,
        },
      });
      await refreshProfile();
      toast.success('League registered successfully!');
      navigate(`/leagues/${res.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create league');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Register New Cricket League
          </h1>
          <p className="text-sm text-slate-500">
            Complete the 3-step setup to launch your tournament workspace.
          </p>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1, label: 'Identity & Branding' },
            { num: 2, label: 'Organizer & Schedule' },
            { num: 3, label: 'Auction Defaults' },
          ].map((item) => (
            <div
              key={item.num}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                step === item.num
                  ? 'border-brand-orange bg-orange-50 text-brand-orange'
                  : step > item.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-current/10">
                {step > item.num ? <Check className="h-3.5 w-3.5" /> : item.num}
              </span>
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1 && 'Step 1: League Identity & Branding'}
              {step === 2 && 'Step 2: Organizer Contact & Schedule'}
              {step === 3 && 'Step 3: Default Purse & Squad Rules'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {step === 1 && (
                <>
                  <Input
                    label="League Name *"
                    required
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="Andheri Turf Premier League"
                  />
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Custom URL Slug (Optional)"
                      value={form.slug}
                      onChange={(e) => update('slug', e.target.value)}
                      placeholder="andheri-turf-2026"
                    />
                    <Input
                      label="Season *"
                      required
                      value={form.season}
                      onChange={(e) => update('season', e.target.value)}
                      placeholder="Season 4 / 2026"
                    />
                  </div>
                  <Input
                    label="City / Area *"
                    required
                    value={form.city}
                    onChange={(e) => update('city', e.target.value)}
                    placeholder="Mumbai"
                  />
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Logo URL (Optional)"
                      value={form.logoUrl}
                      onChange={(e) => update('logoUrl', e.target.value)}
                      placeholder="https://..."
                    />
                    <Input
                      label="Banner URL (Optional)"
                      value={form.bannerUrl}
                      onChange={(e) => update('bannerUrl', e.target.value)}
                      placeholder="https://..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">
                      Tournament Description
                    </label>
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(e) => update('description', e.target.value)}
                      placeholder="8-team floodlit turf cricket championship..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none focus:ring-2 focus:ring-brand-orange/20"
                    />
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Organizer Name *"
                      required
                      value={form.organizerName}
                      onChange={(e) => update('organizerName', e.target.value)}
                    />
                    <Input
                      label="Contact Email *"
                      type="email"
                      required
                      value={form.contactEmail}
                      onChange={(e) => update('contactEmail', e.target.value)}
                    />
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <Input
                      label="Contact Phone"
                      value={form.contactPhone}
                      onChange={(e) => update('contactPhone', e.target.value)}
                      placeholder="+91 98..."
                    />
                    <Input
                      label="Auction Date"
                      type="date"
                      value={form.auctionDate}
                      onChange={(e) => update('auctionDate', e.target.value)}
                    />
                    <Input
                      label="Auction Time"
                      type="time"
                      value={form.auctionTime}
                      onChange={(e) => update('auctionTime', e.target.value)}
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Max Teams"
                      type="number"
                      min={2}
                      max={32}
                      value={form.maxTeams}
                      onChange={(e) => update('maxTeams', Number(e.target.value))}
                    />
                    <Input
                      label="Max Registered Players"
                      type="number"
                      min={10}
                      max={1000}
                      value={form.maxPlayers}
                      onChange={(e) => update('maxPlayers', Number(e.target.value))}
                    />
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input
                      label="Default Team Purse (₹)"
                      type="number"
                      min={1000}
                      value={form.defaultPurse}
                      onChange={(e) => update('defaultPurse', Number(e.target.value))}
                    />
                    <Input
                      label="Minimum Base Price (₹)"
                      type="number"
                      min={100}
                      value={form.minBasePrice}
                      onChange={(e) => update('minBasePrice', Number(e.target.value))}
                    />
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <Input
                      label="Min Squad Size"
                      type="number"
                      min={1}
                      max={25}
                      value={form.minSquadSize}
                      onChange={(e) => update('minSquadSize', Number(e.target.value))}
                    />
                    <Input
                      label="Max Squad Size"
                      type="number"
                      min={1}
                      max={30}
                      value={form.maxSquadSize}
                      onChange={(e) => update('maxSquadSize', Number(e.target.value))}
                    />
                    <Input
                      label="Lot Timer (Seconds)"
                      type="number"
                      min={5}
                      max={300}
                      value={form.timerDurationSec}
                      onChange={(e) => update('timerDurationSec', Number(e.target.value))}
                    />
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 pt-2">
                    <input
                      type="checkbox"
                      checked={form.enablePublicDisplay}
                      onChange={(e) => update('enablePublicDisplay', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-orange focus:ring-brand-orange"
                    />
                    Enable Public Projector / Viewer Display (no login required)
                  </label>
                </>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                {step > 1 ? (
                  <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                ) : (
                  <div />
                )}

                {step < 3 ? (
                  <Button
                    type="button"
                    onClick={() => {
                      if (step === 1 && (!form.name.trim() || !form.city.trim() || !form.season.trim())) {
                        toast.error('Please enter league name, city, and season');
                        return;
                      }
                      setStep(step + 1);
                    }}
                  >
                    Next <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Creating League...' : 'Complete Registration'}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
