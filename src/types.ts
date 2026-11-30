export type Brand = 'Divo Trajes' | 'Divo Fem';

export type Branch =
  | 'Ruta 20'
  | '9 de Julio'
  | 'San Vicente'
  | 'Recta Martinolli'
  | 'Villa María';

export type Segment = 'Novios' | 'Quinceañeras' | 'Egresados' | 'Eventos';

export type AdChannel = 'meta_ads' | 'google_ads';

export type SocialNetwork =
  | 'Instagram'
  | 'Facebook'
  | 'TikTok'
  | 'WhatsApp Estados'
  | 'Google Business';

export type ContentFormat = 'Reel' | 'Carrusel' | 'Historia' | 'Post';

export type ContentStatus =
  | 'Idea'
  | 'En diseño'
  | 'Para aprobar'
  | 'Aprobado'
  | 'Publicado';

export type TeamRole =
  | 'Dirección de Marketing'
  | 'Community Manager'
  | 'Asesora en Línea';

export type DataOrigin =
  | 'ejemplo'
  | 'mastermetrics_live'
  | 'windsor_live'
  | 'csv_excel'
  | 'manual_owl';

export type WindsorConnectorId =
  | 'facebook'
  | 'google_ads'
  | 'instagram'
  | 'facebook_organic'
  | 'google_my_business';

export interface MasterMetricsToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface ConnectorSchemaInfo {
  connector: WindsorConnectorId;
  label: string;
  description: string;
  verifiedFields: string[];
  inspectedFields?: string[];
  lastInspectedAt?: string;
}

export interface DataSourceStatus {
  id: WindsorConnectorId | 'manual_owl';
  label: string;
  origin: DataOrigin;
  lastUpdatedAt: string;
  recordCount: number;
  fileName?: string;
  error?: string;
  inspectedFields?: string[];
}

export interface AdCampaignRow {
  id: string;
  date: string; // YYYY-MM-DD
  channel: AdChannel;
  campaignName: string; // Windsor: campaign_name
  accountName: string; // Windsor: account_name
  brand: Brand;
  segment: Segment;
  branch: Branch;
  spend: number; // Windsor: spend (ARS)
  impressions: number; // Windsor: impressions
  reach: number; // Windsor: reach
  clicks: number; // Windsor: clicks
  leads: number; // Meta: actions_onsite_conversion_total_messaging_connection | Google: conversions
  origin: DataOrigin;
  sourceLabel: string;
}

export interface OrganicAccountMetric {
  id: string;
  brand: Brand;
  network: 'Instagram' | 'Facebook';
  accountHandle: string;
  followers: number; // IG: followers_count | FB: page_fans
  reach: number; // IG: reach | FB: page_impressions_unique
  interactions: number; // likes + comments + saved + shares | page_engaged_users
  profileViews: number; // IG: profile_views / views
  origin: DataOrigin;
  updatedAt: string;
}

export interface OrganicPostMetric {
  id: string;
  brand: Brand;
  network: 'Instagram' | 'Facebook';
  mediaId: string; // IG: media_id | FB: post_id
  permalink: string; // IG: media_permalink | FB: post_permalink
  mediaType: string; // IG: media_type
  caption: string; // IG: caption | FB: post_message
  publishedDate: string; // YYYY-MM-DD
  thumbnailUrl?: string;
  reach: number; // IG: media_reach | FB: post_impressions_unique
  likes: number; // IG: media_like_count | FB: post_reactions
  comments: number; // IG: media_comments_count | FB: post_comments
  saved: number; // IG: media_saved
  shares: number; // IG: media_shares | FB: post_shares
  origin: DataOrigin;
}

export interface GbpBranchMetric {
  branch: Branch;
  locationName: string; // Windsor: location_name
  rating: number; // Windsor: review_average_rating
  totalReviews: number; // Windsor: review_total_count
  newReviews30d: number; // Windsor: review_count (last 30d)
  viewsMaps: number; // Windsor: views_maps
  viewsSearch: number; // Windsor: views_search
  actionsPhone: number; // Windsor: actions_phone
  actionsDirections: number; // Windsor: actions_driving_directions
  actionsWebsite: number; // Windsor: actions_website
  latestReviewComment?: string; // Windsor: review_comment
  origin: DataOrigin;
  updatedAt: string;
}

export interface ManualWeeklyEntry {
  id: string;
  weekStart: string; // YYYY-MM-DD
  branch: Branch;
  brand: Brand;
  notasDePedido: number;
  facturacionArs: number;
  citasAgendadas: number;
  loadedBy: string;
  notes?: string;
  updatedAt: string;
  origin: 'manual_owl';
}

export interface ContentPost {
  id: string;
  fecha: string; // YYYY-MM-DD
  marca: Brand;
  red: SocialNetwork;
  formato: ContentFormat;
  segmento: Segment;
  titulo: string;
  copy: string;
  linkPieza: string;
  responsable: TeamRole;
  estado: ContentStatus;
  thumbnailUrl?: string;
  linkedMediaId?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface KeyDateEvent {
  id: string;
  title: string;
  dateISO: string; // YYYY-MM-DD
  endDateISO?: string;
  description: string;
  category: 'pico' | 'estacional' | 'institucional';
}

export interface DivoAppState {
  campaigns: AdCampaignRow[];
  organicAccounts: OrganicAccountMetric[];
  organicPosts: OrganicPostMetric[];
  gbpBranches: GbpBranchMetric[];
  manualEntries: ManualWeeklyEntry[];
  posts: ContentPost[];
  sources: Record<string, DataSourceStatus>;
  commercialGoals: {
    monthlyOrdersTarget: number; // 1000
    avgTicketTargetArs: number; // 200000
  };
  lastModifiedAt: string;
}
