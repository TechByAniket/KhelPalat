import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { Input } from "@/components/ui/Input";
import { useLeague } from "@/context/LeagueContext";
import { api, ApiError } from "@/services/api";
import type { League } from "@/types";

const createLeagueSchema = z.object({
  name: z.string().trim().min(2, "League name must be at least 2 characters").max(120),
  season: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
});

type CreateLeagueValues = z.infer<typeof createLeagueSchema>;

interface CreateLeagueDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateLeagueDialog({ open, onClose }: CreateLeagueDialogProps) {
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const queryClient = useQueryClient();
  const { setActiveLeagueId } = useLeague();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateLeagueValues>({
    resolver: zodResolver(createLeagueSchema),
    defaultValues: {
      name: "",
      season: "",
      description: "",
      logoUrl: "",
    },
  });

  const mutation = useMutation({
    mutationFn: (values: CreateLeagueValues) =>
      api.post<{ league: League }>("/leagues", {
        name: values.name,
        season: values.season || undefined,
        description: values.description || undefined,
        logoUrl: values.logoUrl || undefined,
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ["leagues"] });
      setActiveLeagueId(data.league.id);
      toast.success(`League "${data.league.name}" created`);
      reset();
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to create league");
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create new league"
      description="Set up a tournament workspace for teams, players, and live auctions."
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <Input
          label="League name"
          placeholder="e.g., Gully Premier League"
          error={errors.name?.message}
          {...register("name")}
        />
        <Input
          label="Season"
          placeholder="e.g., 2026 or Season 4"
          error={errors.season?.message}
          {...register("season")}
        />
        <ImageUploadField
          label="League Logo (optional)"
          value={watch("logoUrl")}
          onChange={(url) =>
            setValue("logoUrl", url, { shouldValidate: true, shouldDirty: true })
          }
          uploadPath="/leagues/logo"
          onUploadingChange={setIsUploadingLogo}
          successMessage="League logo uploaded"
          error={errors.logoUrl?.message}
        />

        <div className="space-y-1.5">
          <label
            htmlFor="league-description"
            className="block text-xs font-medium text-kp-text-secondary"
          >
            Description
          </label>
          <textarea
            id="league-description"
            rows={3}
            placeholder="Brief tournament format, ground rules, or notes..."
            className="w-full rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-[13px] text-kp-text placeholder:text-kp-text-muted hover:border-kp-border-strong focus:border-kp-border-hover focus:outline-none focus:ring-2 focus:ring-kp-border-hover"
            {...register("description")}
          />
          {errors.description?.message && (
            <p className="text-xs text-kp-red">{errors.description.message}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isUploadingLogo} loading={mutation.isPending}>
            Create league
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
