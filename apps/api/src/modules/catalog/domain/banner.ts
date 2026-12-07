import type { BannerLinkType } from '@martnal/shared';

export interface BannerRecord {
  id: string;
  title: string;
  highlight: string | null;
  subtitle: string | null;
  ctaLabel: string;
  imageUrl: string | null;
  imagePath: string | null;
  linkType: BannerLinkType;
  linkId: string | null;
  sortOrder: number;
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface Banner {
  id: string;
  title: string;
  highlight: string | null;
  subtitle: string | null;
  ctaLabel: string;
  imageUrl: string | null;
  linkType: BannerLinkType;
  linkId: string | null;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export type BannerInput = Omit<BannerRecord, 'id' | 'imageUrl' | 'imagePath'>;

export function toBanner(b: BannerRecord): Banner {
  return {
    id: b.id,
    title: b.title,
    highlight: b.highlight,
    subtitle: b.subtitle,
    ctaLabel: b.ctaLabel,
    imageUrl: b.imageUrl,
    linkType: b.linkType,
    linkId: b.linkId,
    sortOrder: b.sortOrder,
    isActive: b.isActive,
    startsAt: b.startsAt?.toISOString() ?? null,
    endsAt: b.endsAt?.toISOString() ?? null,
  };
}

/** Shown in the app now: active and inside its time window. */
export function isLive(b: BannerRecord, now: Date): boolean {
  return (
    b.isActive &&
    (b.startsAt === null || b.startsAt <= now) &&
    (b.endsAt === null || b.endsAt > now)
  );
}

export function bannerProblems(
  b: Pick<BannerInput, 'linkType' | 'linkId' | 'startsAt' | 'endsAt'>,
): string[] {
  const problems: string[] = [];
  const needsTarget = b.linkType === 'category' || b.linkType === 'product';
  if (needsTarget && !b.linkId) problems.push(`Choose the ${b.linkType} the banner opens`);
  if (!needsTarget && b.linkId) problems.push('Only category and product banners have a target');
  if (b.startsAt && b.endsAt && b.endsAt <= b.startsAt)
    problems.push('The end must be after the start');
  return problems;
}
