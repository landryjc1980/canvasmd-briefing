// Shapes shared between the API route handlers and the client components.
// These mirror the Supabase view/table columns confirmed in migrations
// 0067 (drugs), 0090 (voice/share rollups), 0104 (stance).

export type DrugListItem = {
  entity_id: string;
  canonical_name: string;
  kind: "drug" | "trial";
  brand_names: string[];
  tumor_categories: string[];
  total_voices: number;
  months_tracked: number;
  has_stance: boolean;
};

export type SourceKind = "podcast" | "x";

// One point in the share-of-voice chart: a month with podcast/x split, both in
// raw "voices" and normalized share-of-area (0..1) terms.
export type VoicePoint = {
  month: string; // YYYY-MM-DD (first of month)
  podcastVoices: number;
  xVoices: number;
  totalVoices: number;
  podcastShare: number | null; // share-of-area for the selected area
  xShare: number | null;
};

// One point in the stance chart.
export type StancePoint = {
  month: string;
  positive: number;
  neutral: number;
  skeptical: number;
  negative: number;
  classified: number;
  practiceChanging: number;
  netSentiment: number | null;
};

// One point in the discussion-depth series: podcast episodes that month split by
// whether the drug was substantively discussed vs only name-dropped.
export type DepthPoint = {
  month: string;
  substantive: number;
  incidental: number;
};

export type EvidenceItem = {
  occurred_at: string;
  source_kind: SourceKind;
  stance_valence: string;
  practice_signal: string;
  stance_axis: string[];
  disease_area: string[];
  quote: string | null; // VERBATIM source — tweet content or transcript snippet (never AI text)
  rationale: string | null; // the AI's "why this stance" read (was `evidence`)
  sourceUrl: string | null; // permalink to the tweet (X)
  audioUrl: string | null; // episode audio enclosure (podcast)
  startMs: number | null; // timestamp of the quoted moment, for seek-to-play
  episodeTitle: string | null;
  showName: string | null;
};

export type DrugOverview = {
  drug: {
    entity_id: string;
    canonical_name: string;
    generic_name: string | null;
    brand_names: string[];
    tumor_categories: string[];
    kind: "drug" | "trial";
  };
  stats: {
    totalVoices: number;
    monthsTracked: number;
    favorableShare: number | null; // 0..1 across all classified stance
    netSentiment: number | null; // -1..1 weighted across all classified
    practiceChanging: number;
    peakMonth: string | null;
    peakVoices: number;
  };
  areas: string[]; // tumor areas with share-of-voice data (for the normalize toggle)
  voiceSeries: VoicePoint[];
  stanceSeries: StancePoint[];
  evidence: EvidenceItem[];
  // Mention depth (podcast): how substantively the drug is discussed, not just how often named.
  depth: {
    primary: number; // a focus — a cluster of 3+ mentions within one episode
    secondary: number; // discussed briefly — a 2-mention cluster
    incidental: number; // name-drop only — singleton mentions
    substantiveEpisodes: number; // primary + secondary
    totalPodcastEpisodes: number;
    substantiveShare: number | null; // 0..1, or null if no podcast mentions
  };
  depthSeries: DepthPoint[];
  context: DrugContext; // company, regulatory, trials, top KOLs — everything links to evidence
};

// Cross-dimension context for a drug — ties the SoV/stance view to the company,
// the regulatory timeline, the discussed trials, and the doctors driving it.
export type DrugContext = {
  company: { id: string; name: string; role: string | null } | null;
  approvals: { title: string; on: string | null; company: string | null }[];
  trials: { nctId: string; acronym: string | null; title: string; phase: string | null; status: string | null }[];
  topKols: { id: string; name: string; specialty: string | null; institution: string | null; episodes: number }[];
};

// ---- Opinion evolution (stance over time) ----------------------------------
// One dated stance, scored -2..+2 (enthusiastic→negative), for a sparkline.
export type EvoPoint = { date: string; score: number };

// A KOL whose stance on a drug shifted meaningfully over time.
export type Mover = {
  personId: string;
  personName: string;
  specialty: string | null;
  drugId: string;
  drugName: string;
  drugKind: "drug" | "trial";
  fromLabel: string; // valence label of the early window
  toLabel: string; // valence label of the recent window
  shift: number; // recent − early, on the -4..+4 valence scale
  n: number; // # attributed stances backing the trajectory
  firstDate: string;
  lastDate: string;
  confidence: "x" | "single-guest" | "mixed"; // how the stance was attributed to this person
  points: EvoPoint[];
};

// A drug the whole field's stance moved on over time (field-level, no attribution needed).
export type DrugShift = {
  drugId: string;
  drugName: string;
  drugKind: "drug" | "trial";
  fromLabel: string;
  toLabel: string;
  shift: number;
  n: number; // # classified stances behind the trajectory
  firstDate: string;
  lastDate: string;
  points: EvoPoint[]; // monthly net stance, for the sparkline
};

// Field-level (all speakers) net stance for a drug in a month.
export type FieldEvoPoint = { month: string; net: number | null; n: number };

export type DrugEvolution = {
  drug: { entity_id: string; canonical_name: string; kind: "drug" | "trial" };
  field: FieldEvoPoint[]; // the whole field's net stance over time
  movers: Mover[]; // KOLs who shifted on this drug
};

// ---- Consensus & open questions --------------------------------------------
// One conversation backing a canonical question (for verbatim drill-down).
export type ConsensusConversation = {
  gloss: string | null; // AI one-sentence summary of what was discussed
  context: string; // the AI clinical-question tag
  drug: string | null;
  drugId: string | null; // links back to the Drug Overview hub
  episodeTitle: string | null;
  showName: string | null;
  date: string | null;
  audioUrl: string | null; // listen at the moment, reusing the Evidence Rail standard
  startMs: number | null;
};

// A canonical clinical question (a cluster of related conversation tags) + where
// the field is landing on it.
export type ConsensusQuestion = {
  id: string;
  area: string;
  label: string; // representative question text
  conversations: number;
  episodes: number;
  drugs: string[];
  firstDate: string | null;
  lastDate: string | null;
  status: "emerging-consensus" | "leaning" | "contested" | "early";
  netStance: number | null; // -2..+2 mean valence of the involved drugs in this area
  stanceN: number;
  glosses: string[]; // example AI summaries
  items: ConsensusConversation[]; // drill-down
};

export type ConsensusArea = {
  area: string;
  questions: ConsensusQuestion[];
};

// ---- KOL relationship network (the doctor map) -----------------------------
// Built from the public-safe people graph (v_public_person + person_appearances
// + v_public_person_topics). Nodes = doctors, links = co-appearance on the same
// episode. Associational only — "appears with" / "discusses", never attributive.
export type KolNode = {
  id: string;
  name: string;
  specialty: string | null;
  appearances: number; // node size
  topAreas: string[];
  drugCount: number;
};
export type KolLink = {
  source: string;
  target: string;
  weight: number; // shared episodes (edge thickness)
};
export type KolNetwork = {
  nodes: KolNode[];
  links: KolLink[];
  facets: { areas: string[]; drugs: string[]; shows: string[] };
  total: number; // matching doctors before the top-N cap
  shown: number;
};

export type PersonTopicRow = {
  canonical_name: string;
  kind: "drug" | "trial";
  episode_count: number;
  mention_count: number;
};
export type PersonEpisodeRow = {
  episode_title: string;
  show_title: string | null;
  published_at: string | null;
  role: string;
};
export type PersonDetail = {
  person: {
    person_id: string;
    display_name: string;
    specialty: string | null;
    institution: string | null;
    x_handle: string | null;
    appearance_count: number;
    category: string;
  };
  topics: PersonTopicRow[];
  episodes: PersonEpisodeRow[];
};

// ---- KOL intelligence (leaderboard + dossier) ------------------------------
export type Facets = {
  drugs: { name: string; kind: "drug" | "trial" }[];
  areas: string[];
};

// One row of the Top-Voices / Speaker leaderboard.
export type LeaderboardRow = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  onTopicEpisodes: number; // episodes on the selected drug/area (= totalEpisodes when mode=all)
  onTopicMentions: number;
  totalEpisodes: number; // overall appearances
  lastActive: string | null; // YYYY-MM-DD of most recent episode
  recent: number; // episodes in the last 180 days
  influence: number; // "invited as the expert" score — default rank for All voices
  invited: number; // times a guest (invited expert), the core of influence
  xRecent: number; // posts on their linked X account in the last 180 days
};
export type LeaderboardResult = {
  mode: "drug" | "area" | "all";
  value: string | null;
  sort: "influence" | "volume" | "recent";
  rows: LeaderboardRow[];
  total: number; // matching doctors before the limit
};

// "Who looks like Dr. X" — a similar doctor + why.
export type LookalikeRow = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  score: number; // 0..1
  sharedDrugs: string[];
  sharedAreas: string[];
  sharedShows: string[];
  coAppearances: number;
};

export type DossierTopic = { id: string; name: string; kind: "drug" | "trial"; episodes: number; mentions: number };
export type DossierShow = { name: string; episodes: number };
export type EgoNode = { id: string; name: string; specialty: string | null; appearances: number };
export type EgoLink = { source: string; target: string; weight: number };
export type DossierEpisode = {
  episodeId: string | null;
  title: string;
  show: string | null;
  date: string | null;
  role: string;
  audioUrl: string | null; // listenable in place — no dead-end captions
};

// A person's stance on one drug — attributed via X-authorship or single-guest
// episodes (the "Where they stand" panel). Sparse but high-confidence.
export type PersonDrugStance = {
  drugId: string;
  drugName: string;
  kind: "drug" | "trial";
  n: number; // # attributed substantive stances
  nPosts: number; // of n, how many are the person's own X posts (their words)
  nEpisodes: number; // of n, how many are episode-level (a show they guested on)
  basis: "posts" | "episodes" | "mixed"; // what the label actually rests on
  score: number; // mean valence, -2..+2
  label: string; // Champion | Positive | Mixed | Skeptical | Negative
  tone: "champion" | "positive" | "neutral" | "negative"; // for coloring
  practiceChanging: boolean;
  trend: "cooling" | "warming" | null;
};

export type KolDossier = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  institutionAsOf: number | null;
  xHandle: string | null;
  totalEpisodes: number;
  lastActive: string | null;
  recent: number;
  topAreas: string[];
  topics: DossierTopic[];
  shows: DossierShow[];
  lookalikes: LookalikeRow[];
  ego: { nodes: EgoNode[]; links: EgoLink[] };
  recentEpisodes: DossierEpisode[];
  stance: PersonDrugStance[]; // "Where they stand" — per-drug attributed stance
  payments: KolPayments | null; // CMS Open Payments (industry $), with a paid-vs-organic COI lens
};

// CMS Open Payments for a doctor — industry money received, and the med-affairs
// conflict lens: which drugs they discuss on-air are marketed by a paying sponsor.
export type KolPayments = {
  npi: string | null;
  totalReceived: number;
  years: number[];
  distinctCompanies: number;
  totalPayments: number; // # of payment records
  byCompany: {
    companyId: string | null;
    company: string; // canonical company name (or manufacturer_raw fallback)
    total: number;
    count: number;
    kinds: string[]; // e.g. consulting, speaking, research
    matched: boolean; // company_id resolved to an onc company we track
  }[];
  // paid-vs-organic: drugs this KOL discusses on-air that a paying sponsor markets
  conflicts: { company: string; drugs: { id: string; name: string }[] }[];
};

// ---- "What changed" brief (30d vs prior 30d) --------------------------------
export type BriefSovMover = {
  drugId: string;
  drugName: string;
  kind: "drug" | "trial";
  current: number; // podcast mentions, last 30d
  previous: number; // podcast mentions, the 30d before
  delta: number;
};
export type BriefStanceShift = {
  drugId: string;
  drugName: string;
  kind: "drug" | "trial";
  from: number; // mean valence, prior window (-2..+2)
  to: number; // mean valence, last 30d
  shift: number;
  n: number; // classified stances across both windows
};
export type BriefRisingVoice = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  recent: number; // episodes last 180d
  total: number; // career episodes
};
export type BriefData = {
  windowDays: number;
  generatedAt: string;
  coverage: { episodesInWindow: number };
  sovMovers: BriefSovMover[];
  stanceShifts: BriefStanceShift[];
  kolMovers: Mover[];
  rising: BriefRisingVoice[];
};

export type PersonSearchRow = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  totalEpisodes: number;
};

// ---- Reading dashboard: journal leaderboard + shared-article intelligence --
export type JournalLeaderboardRow = {
  source: string; // raw key (journal name, or domain when journal is unattributed) — used to drill in
  displayName: string; // human-facing name (raw domains prettified, journals passed through)
  articles: number;
  shares: number;
  physicians: number;
  lastShared: string | null;
};
// One article under a source, for the expandable leaderboard drill-down.
export type SourceArticle = {
  id: string;
  title: string;
  url: string;
  sharers: number; // distinct KOL accounts that shared it
  sharerList: ArticleSharer[]; // WHO shared it (most recent first)
  tumorCategories: string[];
  lastShared: string | null;
};
export type ArticleSharer = {
  name: string | null;
  handle: string | null; // x handle, no leading @
  avatar: string | null;
};
export type TopSharedArticle = {
  id: string;
  title: string;
  url: string; // canonical (tracking params stripped)
  domain: string;
  journal: string | null; // true journal name (0145), null for trade press
  tumorCategories: string[];
  sharers: number; // distinct KOL accounts that shared it
  lastShared: string;
};
// One article in the live feed, with the physicians who shared it.
export type RecentDoctorShare = {
  articleId: string;
  title: string;
  url: string;
  domain: string;
  journal: string | null;
  sharedBy: string[]; // up to 3 physician names, most recent first
  lastShared: string;
};
export type ReadingData = {
  windowDays: number | null; // null = all-time (the leaderboard/top-shared default)
  latestWindowDays: number; // the live feed always has a window (default 30)
  journals: JournalLeaderboardRow[];
  topShared: TopSharedArticle[];
  recentShares: RecentDoctorShare[];
};

// ---- Weekly Briefing (per tumor area) ----------------------------------------
// The clinician-facing "what moved this week in {area}" digest: top papers with
// the verified oncologists who shared them (+ their X engagement), the loudest
// individual tweets, and the area's recent podcast episodes. Every figure is a
// real, linkable source.
// v2 "The Movers": the atom is the DRUG, not the paper. Each mover fuses two
// independent signals — how substantively KOLs discussed it on PODCASTS
// (mention_conversations glosses) and how loudly clinicians shared its papers on
// X — into one ranked "what's moving this week" spine, with a regulatory rail on
// top and a two-column receipts drawer (what was said + the papers shared).
export type BriefingSharer = {
  name: string;
  handle: string | null;
  avatar: string | null; // real X profile image (pbs.twimg.com), initials fallback
  tweetUrl: string | null;
  text: string | null;
  receiptNote?: string | null; // retained excerpt when the original X URL is unavailable
  lang?: string | null;   // ADDITIVE — original language (translation lane, 0322)
  textEn?: string | null; // ADDITIVE — stored English translation; original stays the receipt
  thread?: { id: string; text: string; tweetUrl: string | null }[]; // ADDITIVE — same-author thread continuations
  quotedContext?: { url: string | null; title: string | null; text: string | null; description?: string | null }; // ADDITIVE — the post or article being quoted
  likes: number;
  retweets: number;
  quotes?: number; // quote-posts (absent on pre-2026-07-24 snapshots)
  views: number;
  repostedBy?: {
    name: string;
    handle: string | null;
    avatar: string | null;
    tweetUrl: string | null;
  }[]; // classic reposts grouped under this authored/quote post
  sourceLane?: "clinician" | "publisher" | "other"; // lane follows this post's author
  // ADDITIVE — a reply under a post about the paper (journal or clinician thread), with whom it answered
  replyTo?: { handle: string | null; name: string | null } | null;
  original?: {
    name: string;
    handle: string | null;
    avatar: string | null;
    tweetUrl: string | null;
  };
};
// One journal paper about a mover drug, with the verified oncologists who shared it.
export type BriefingPaper = {
  title: string;
  url: string;
  journal: string | null;
  domain: string | null; // article host — lets us show a clean news-outlet source + "News" badge when there's no journal
  abstract: string | null; // PubMed abstract (structured sections joined), for the expandable read
  description?: string | null;
  sharers: BriefingSharer[]; // CAPPED for payload size — never render its length as a count
  sharerCount?: number; // the real number of verified clinicians who shared it (uncapped)
  topLikes: number;
  posts?: BriefingSharer[]; // the clinicians' actual tweets about the paper (expandable "what they said")
  publishers?: string[]; publisherPosts?: BriefingSharer[]; otherPosts?: BriefingSharer[]; // institutional + uncategorized authored evidence
  peerReviewed?: boolean; // producer's authoritative journal-vs-trade flag (has journal/PMID/DOI). Optional: absent on pre-2026-07-28 snapshots → fall back to the domain heuristic.
};
// One podcast conversation about a mover drug — the AI gloss of what was SAID,
// seekable to the moment.
export type BriefingPod = {
  gloss: string;
  mentionCount: number;
  startMs: number | null;
  episodeId: string; // real episodes.id UUID — used to count distinct episodes ("N conversations")
  episodeTitle: string;
  show: string;
  showArt: string | null; // podcast show artwork, shown next to the clip
  audioUrl: string | null;
  sourceUrl?: string | null;
  durationSeconds?: number | null;
  publishedAt: string;
};
// A regulatory-rail line (FDA approval / trial readout / congress).
export type BriefingEvent = {
  type: string; // drug_approval | trial_results_posted | trial_status_change | meeting_window
  title: string;
  drug: string | null;
  company: string | null;
  occurredOn: string | null;
  ahead: boolean; // true = upcoming congress, false = already happened
  drugId: string | null; // anchors a jump to the mover row
  application?: string | null;
  sourceUrl?: string | null;
  nct?: string | null;
  whyStopped?: string | null;
};
// One classified take behind the stance counts — the auditable "receipt".
export type BriefingStanceTake = {
  valence: string; // enthusiastic | favorable | equipoise | skeptical | negative
  text: string; // the classifier's evidence line (quote or paraphrase)
  verbatim: boolean; // words verified present in the source (X posts only) → safe to quote
  sourceType: "podcast" | "x";
  sourceLabel: string; // "Show — Episode title" or "Name (@handle)"
  url: string | null; // episode audio / tweet permalink
  occurredAt: string | null;
  practiceChanging: boolean;
};
// Directional takes DETECTED for a drug (from pharma_stance) — classified excerpts only, ≥4 or null.
export type BriefingStance = {
  total: number; // voiced opinions (excludes 'unclear' backbone/comparator mentions)
  favorable: number; // enthusiastic + favorable
  skeptical: number; // skeptical + negative
  mixed: number; // equipoise
  quote: string; // one traceable evidence line (prefers a practice-changing take)
  practiceChanging: boolean;
  axis: string | null; // dominant stance axis (efficacy | safety | access | sequencing | …)
  // ADDITIVE (2026-07-22 receipts) — old snapshots omit these; StanceBlock degrades gracefully.
  quoteVerbatim?: boolean; // whether the lead quote is a verified verbatim source quote
  episodeCount?: number; // podcast episodes among the classified mentions
  postCount?: number; // X posts among the classified mentions
  takes?: BriefingStanceTake[]; // the receipts, most-signal first (capped; may be < total)
};
export type BriefingMover = {
  drugId: string;
  drug: string; // canonical name
  brand: string | null;
  company: string | null;
  score: number;
  signalShape: "both" | "pods" | "x" | "regulatory";
  delta: number; // momentum: this week's total activity (convos + X + papers) minus the prior 2 weeks' (▲/▼)
  podConvs: number; // intra-episode SEGMENTS (depth) — not the headline count
  podEpisodes: number; // distinct EPISODES = the honest "N conversations" count
  podShows: number; // distinct shows across those episodes (breadth)
  xSharers: number; // distinct this-week clinician sharers (tweet takes)
  articleCount: number; // distinct shared journal articles about this drug (title+abstract match)
  podPct: number; // 0..100 podcast share of the 3-way signal bar
  xPct: number; // 0..100 X share
  articlePct: number; // 0..100 article share
  topLikes: number;
  why: string | null; // the single highest-mention gloss, verbatim (the row's one-liner)
  eventChip: string | null; // e.g. "FDA approval · 3d ago"
  stanceChip: string | null; // only when clearly practice-changing/favorable
  stance?: BriefingStance | null; // field reception; null when opinion signal is too thin
  avatars: string[]; // up to 4 X sharer avatar urls for the collapsed row
  showArt: string[]; // up to 4 podcast show artwork urls (fills the pile when X is sparse)
  shows: string[]; // up to 3 podcast show names for the collapsed row
  posts: BriefingSharer[]; // drawer: the KOL tweets that named this drug (their takes)
  publisherPosts?: BriefingSharer[];
  otherPosts?: BriefingSharer[];
  papers: BriefingPaper[]; // drawer: journal papers a KOL shared while naming this drug
  podcast: BriefingPod[]; // drawer: podcast evidence
  subAreas?: string[]; // within-area sub-indications this item touches (sub-tumor filter)
  congress?: boolean; // touches the active congress (badge + Live-coverage scope)
};
// A within-area sub-indication present this week (GU → prostate/bladder/kidney).
export type BriefingSubArea = { key: string; label: string; count: number };
// The active congress (Congress Mode v1). Status/Day-N are derived CLIENT-side from the dates,
// so a cached snapshot can never display a wrong "Day 2". Absent ~95% of weeks.
export type BriefingCongress = {
  key: string; name: string; shortName: string; location: string | null;
  startDate: string; endDate: string; // ISO YYYY-MM-DD
  taggedStories: number;
};
// A clinician driving the week's conversation on X (the "Most active" people lens).
export type BriefingKol = {
  name: string;
  handle: string | null;
  avatar: string | null;
  institution: string | null; // primary institution (Dana-Farber…) — the "who are they at?" answer
  tweets: number; // count of their in-area tweets this window
  drugs: string[]; // distinct drugs they discussed (up to a few)
  peakLikes: number;
  amp?: number; // reposts + quote-posts earned across ALL their window posts (Voices ranking); absent on pre-2026-07-24 snapshots
  paperShares?: number; // distinct papers they shared this window
  referenceKol?: boolean; // curated specialty reference expert; preserves server ordering
  posts: BriefingSharer[]; // their actual tweets (for the expandable card)
  articles: { title: string; url: string; journal: string | null; domain: string | null; abstract?: string | null; description?: string | null; peerReviewed?: boolean }[]; // articles they shared
  specialtyLocal?: boolean; // false = relevant content from a physician outside this specialty
  subAreas?: string[];
  congress?: boolean;
};
// A journal article the field shared this week (the "what's being read" lens — includes
// the many papers whose titles never name a drug, so they're invisible in the drug spine).
export type BriefingArticle = {
  title: string;
  url: string;
  journal: string | null;
  domain: string | null;
  doi?: string | null;
  pmid?: string | null;
  abstract: string | null; // PubMed abstract, for the expandable read
  description?: string | null; // publisher/source context when no abstract exists
  publishedAt?: string | null;
  circulationState?: "newly_published" | "resurfaced" | "publication_date_unknown";
  sharers: number; // distinct accounts total (KOL + publisher)
  kolSharers: number; // distinct eligible clinicians, deduplicated by person
  publishers: string[]; publisherPosts?: BriefingSharer[]; otherPosts?: BriefingSharer[]; // institutional + uncategorized authored evidence
  faces: string[]; // up to 5 KOL sharer avatar urls
  topLikes: number;
  posts: BriefingSharer[]; // the actual tweets the KOLs posted about this paper (expandable)
  sharerPeople?: BriefingEvidenceSharer[]; // person-deduped identities for the compact Readout proof row
  revealableClinicianCount?: number; // identities represented by serialized clinician receipts
  authoredClinicianCount?: number; // uncapped distinct clinicians who added their own words
  peerReviewed?: boolean; // producer's authoritative journal-vs-trade flag (has journal/PMID/DOI). Optional: absent on pre-2026-07-28 snapshots → fall back to the domain heuristic.
  subAreas?: string[];
  congress?: boolean;
};

export type BriefingEvidenceSharer = {
  name: string;
  handle: string | null;
  avatar: string | null;
  tweetUrl: string | null;
};

export type BriefingEvidenceOverlayItem = {
  id: string;
  articleIds?: string[];
  windowClinicianCount: number;
  // Only an explicit start proves an edition-scoped count. Older/rolling overlays lack it.
  windowStartAt?: string | null;
  windowAsOf?: string;
  windowFaces?: string[];
  windowPosts?: BriefingSharer[];
  windowSharerPeople?: BriefingEvidenceSharer[];
  windowAuthoredClinicianCount?: number;
  kolSharers: number;
  faces: string[];
  posts: BriefingSharer[];
  sharerPeople: BriefingEvidenceSharer[];
  authoredClinicianCount?: number;
};

export type BriefingEvidenceOverlay = {
  generatedAt: string;
  overlays: BriefingEvidenceOverlayItem[];
};

// The replies under posts about a paper (readout-discussion): counted for everyone,
// quoted only for clinicians we can identify whose text the retention policy kept.
export type ReadoutDiscussionReply = {
  id: string;
  tweetUrl: string | null;
  name: string;
  handle: string | null;
  avatar: string | null;
  text: string;
  postedAt: string | null;
  likes: number;
  retweets: number;
  views: number;
  replyTo: { handle: string | null; name: string | null } | null;
  rootKind: string;
  rootHandle: string | null;
};
// The journal's own post about the paper: a link and its reach, never attention.
export type ReadoutPublisherPost = {
  postId: string;
  handle: string | null;
  name: string | null;
  avatar: string | null;
  tweetUrl: string | null;
  postedAt: string | null;
  views: number;
  likes: number;
  replies: number;
  retweets: number;
  quotes: number;
};
// A post the panel reposted that we hold no row for (the journal's tweet we missed, an
// author's announcement); linkable by id, named when the poster is known.
export type ReadoutOriginalPost = {
  postId: string;
  handle: string | null;
  name: string | null;
  tweetUrl: string;
  repostedBy: number;
};
export type ReadoutDiscussionArticle = {
  articleId: string;
  replyCount: number;
  clinicianReplyCount: number;
  quoted: ReadoutDiscussionReply[];
  publisherPosts?: ReadoutPublisherPost[];
  originalPosts?: ReadoutOriginalPost[];
};
export type ReadoutDiscussion = {
  generatedAt: string;
  since: string;
  articles: ReadoutDiscussionArticle[];
};

export type ReadoutArchivedCard = {
  area: string;
  card: HeroCard & {
    rankTotal?: number;
    rankTrace?: { input: string; value: number; weight: number; contribution: number }[];
  };
  evidence: BriefingData;
  firstSeen: string;
  lastSeen: string;
};

export type ReadoutArchivedCardSummary = Omit<ReadoutArchivedCard, "evidence">;

export type ReadoutListenEpisode = {
  episodeId: string;
  title: string;
  show: string;
  showArt: string | null;
  audioUrl: string | null;
  sourceUrl: string | null;
  description: string | null;
  publishedAt: string;
  durationSeconds: number | null;
  areas: string[];
};

export type ReadoutRegulatoryCandidate = {
  id: string;
  kind: "event";
  regulatoryKind: "approval" | "label" | "safety";
  eligibleLabel: string;
  headline: string;
  sourceLabel: string;
  url: string;
  occurredOn: string | null;
  areas: string[];
  /** Canonical identity of the regulatory notice, never its supporting study. */
  canonicalArticleId?: string;
  articleIds: string[];
  drugTags?: string[];
  finding?: string | null;
  /** Raw regulator copy, kept separate from legacy trial-background findings. */
  sourceExcerpt?: string | null;
  primarySources?: Array<Partial<HeroSupportLink> & { url: string; label?: string }>;
  primaryStudy?: {
    id: string;
    title: string;
    url: string | null;
    sourceLabel: string;
    abstract?: string | null;
    description?: string | null;
  } | null;
  relatedCoverage?: HeroSupportLink[];
  metrics: {
    clinicians: number;
    cliniciansFeedEligible: number;
    reposters: number;
    totalSharers: number;
    lastSharedAt: string | null;
  };
};

export type ReadoutBreakingCandidate = {
  studySetting?: "preclinical" | null;
  id: string;
  kind: "paper";
  publicationClass?: "research" | "review" | "commentary" | "preprint" | "guideline" | "unknown";
  headline: string;
  sourceLabel: string;
  url: string;
  doi: string | null;
  pmid: string | null;
  pubDate: string | null;
  areas: string[];
  canonicalArticleId?: string;
  articleIds: string[];
  excerpt: string | null;
  excerptSourceLabel: string;
  /** Mornings-readable source text (canvasmd briefing, 2026-12-22); see EditorialArticle.leadReadable. */
  leadReadable?: boolean;
  metrics: ReadoutRegulatoryCandidate["metrics"] & {
    recentClinicians: number;
    previousClinicians: number;
  };
};

export type ReadoutDesignationCandidate = {
  id: string;
  kind: "designation";
  designationKind: "priority_review" | "fast_track" | "breakthrough_therapy" | "orphan_drug";
  label: string;
  headline: string;
  sourceLabel: string;
  url: string;
  occurredOn: string | null;
  dateLabel?: "Published" | "First shared";
  areas: string[];
  canonicalArticleId?: string;
  articleIds: string[];
  description?: string | null;
  metrics: ReadoutRegulatoryCandidate["metrics"];
};

export type ReadoutWindowPayload = {
  generatedAt: string;
  windowDays: 1 | 7;
  attentionWindow?: {
    startAt: string;
    editionDate: string;
    timeZone: "America/New_York";
    kind: "edition" | "seven-day";
  } | null;
  area: string;
  cards: ReadoutArchivedCardSummary[];
  moreCards?: ReadoutArchivedCardSummary[];
  currentEdition?: unknown;
  editionHistory?: unknown[];
  historyDays?: number;
  fallbackWindowHours?: 72 | null;
  overlays: BriefingEvidenceOverlayItem[];
  episodes: ReadoutListenEpisode[];
  regulatoryCards: ReadoutRegulatoryCandidate[];
  breakingCards?: ReadoutBreakingCandidate[];
  designationCards: ReadoutDesignationCandidate[];
  candidateGeneratedAt: string | null;
  stale?: boolean;
  /** Set only when today's edition is not available and the reader is served the
   * most recent good edition instead. currentEdition keeps its own real date. */
  previousEdition?: boolean;
};
// A clinical trial the field is TALKING ABOUT this week — matched by acronym against
// podcast conversations, KOL tweets and shared-article title/abstracts (not the raw
// CT.gov update feed). Enriched with CT.gov metadata for the card.
// Readout Watch (trial-stories Phase 1): registry-anchored anticipation card. Every string
// the server sends is a templated CT.gov fact — render `line`/`move.line` verbatim; never
// compose copy client-side (the language control lives server-side by design).
export type ReadoutWatchCard = {
  storyId: string;
  nctId: string;
  acronym: string | null;
  title: string;
  phase: string;
  primaryCompletionDate: string;
  sponsor: string | null;
  intervention: string | null;
  line: string;                 // "Registry lists primary completion September 2026"
  move?: { from: string; to: string; occurredOn: string; line: string } | null;
  url: string;                  // CT.gov study page
};

export type BriefingTrial = {
  nctId: string;
  acronym: string | null;
  title: string;
  phase: string | null;
  status: string | null;
  sponsor: string | null;
  interventions: string[]; // the drug/intervention names
  podMentions: number; // distinct podcast conversations naming it this week
  xMentions: number; // distinct KOL tweets naming it
  articleMentions: number; // distinct shared articles naming it (title/abstract)
  totalMentions: number;
  resultsFresh: boolean; // results posted in the last ~120d (a real readout)
  pods: BriefingPod[]; // the podcast conversations that named it (clip + listen)
  posts: BriefingSharer[]; // the tweets that named it
  publisherPosts?: BriefingSharer[];
  otherPosts?: BriefingSharer[];
  articles: BriefingPaper[]; // the papers that named it (title/abstract)
  url: string; // clinicaltrials.gov permalink
  subAreas?: string[];
  congress?: boolean;
};
// ---- Unified evidence (drug OR trial) — who/what discusses it ---------------
export type EvidencePod = {
  episodeId: string;
  episodeTitle: string;
  show: string | null;
  showArt: string | null;
  audioUrl: string | null;
  startMs: number | null;
  gloss: string;
  date: string | null;
};
export type EvidencePost = {
  handle: string | null;
  name: string;
  avatar: string | null;
  text: string | null;
  url: string | null;
  date: string | null;
  valence: string | null; // stance valence (favorable/skeptical/…) when classified
};
export type EvidenceArticle = {
  id: string;
  title: string;
  url: string;
  journal: string | null;
  abstract: string | null;
  date: string | null;
  sharers: { name: string; handle: string | null }[];
};
export type EvidenceKol = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  episodes: number;
};
export type EntityEvidence = {
  entityId: string;
  name: string;
  kind: "drug" | "trial";
  windowDays: number | null;
  focusPerson: { id: string; name: string } | null; // set when drilled into one KOL
  counts: { podcasts: number; posts: number; articles: number; kols: number };
  podcasts: EvidencePod[];
  posts: EvidencePost[];
  articles: EvidenceArticle[];
  kols: EvidenceKol[];
};

// ---- Companies surface ------------------------------------------------------
export type CompanyListItem = {
  id: string;
  name: string;
  ticker: string | null;
  hqCountry: string | null;
  drugCount: number;
  trialCount: number;
  approvals: number; // FDA events tied to the company
  paidKols: number; // distinct doctors they paid (Open Payments)
};
export type CompanyDrug = {
  entityId: string;
  name: string;
  brands: string[];
  areas: string[];
  role: string | null; // marketer | originator | ...
  isPrimary: boolean;
  voices: number; // total distinct voices (podcast+X) all-time — portfolio weight
};
export type CompanyTrial = {
  nctId: string;
  acronym: string | null;
  title: string;
  phase: string | null;
  status: string | null;
  inCorpus: boolean;
};
export type CompanyEvent = { type: string; title: string; on: string | null; drug: string | null; drugId: string | null };
export type CompanyPaidKol = {
  personId: string;
  name: string;
  total: number;
  inGraph: boolean; // linkable to a dossier
  specialty: string | null;
};
export type CompanyDetail = {
  id: string;
  name: string;
  ticker: string | null;
  hqCountry: string | null;
  aliases: string[];
  drugCount: number;
  trialCount: number;
  totalPaid: number; // Σ Open Payments from this company to tracked doctors
  paidKolCount: number;
  drugs: CompanyDrug[];
  trials: CompanyTrial[];
  events: CompanyEvent[];
  paidKols: CompanyPaidKol[];
};

// ---- Trials (CT.gov) surface ------------------------------------------------
export type TrialListItem = {
  nctId: string;
  acronym: string | null;
  title: string;
  phase: string | null;
  status: string | null;
  sponsor: string | null;
  company: string | null;
  companyId: string | null;
  areas: string[];
  interventions: string[]; // drug/intervention names
  enrollment: number | null;
  hasResults: boolean;
  inCorpus: boolean; // the field actually discusses this one
  primaryCompletion: string | null;
  lastUpdate: string | null;
};
export type TrialDrugLink = { name: string; entityId: string | null }; // links to /?drug= when we track it
export type TrialDiscussant = {
  id: string;
  name: string;
  specialty: string | null;
  institution: string | null;
  episodes: number;
};
export type TrialDetail = {
  nctId: string;
  acronym: string | null;
  title: string;
  phase: string | null;
  status: string | null;
  whyStopped: string | null;
  studyType: string | null;
  conditions: string[];
  interventions: TrialDrugLink[];
  sponsor: string | null;
  sponsorClass: string | null;
  company: string | null;
  companyId: string | null;
  collaborators: string[];
  enrollment: number | null;
  startDate: string | null;
  primaryCompletion: string | null;
  completionDate: string | null;
  resultsPosted: string | null;
  hasResults: boolean;
  areas: string[];
  inCorpus: boolean;
  entityId: string | null; // drugs-table trial entity (when the field discusses it)
  discussants: TrialDiscussant[]; // KOLs who discuss this trial on-air
  url: string; // clinicaltrials.gov permalink
};

// A TOPIC atom — a cluster of this-area papers/discussion on a subtype, biomarker, or
// procedure that names no single tracked drug (the non-drug depth the drug-mover threshold
// hides: colorectal, ctDNA, CAR-T…). Area-precedence + peer-vetted (verified physician) gated.
export type BriefingTopic = {
  key: string;
  label: string; // "Colorectal cancer"
  paperCount: number;
  doctorCount: number; // distinct verified clinicians who shared its papers
  topLikes: number;
  why: string | null; // AI takeaway (the theme the field engaged with)
  papers: BriefingPaper[];
  posts: BriefingSharer[];
  podcast: BriefingPod[];
};
// An atom-agnostic STORY — the best thing happening this week whether its atom is a DRUG
// (reuse the mover), a highly-shared PAPER, or a TOPIC cluster. Same card shell as the drug
// card (headline → description → metric line → one lead evidence → see all); only the metric
// line + lead evidence adapt by `kind`.
export type BriefingStory = {
  kind: "drug" | "paper" | "topic" | "trial";
  id: string; // drugId | paper:<key> | topic:<key>
  headline: string;
  subtitle: string | null; // drug: "brand · company"; paper: journal/domain; topic: "N papers · M doctors"
  description: string | null; // AI why/takeaway
  score: number | null; // drug only (the area-relative fusion score)
  delta: number; // drug momentum (0 otherwise)
  bar: [number, number, number] | null; // drug 3-channel signal bar [pod%, x%, article%]
  podConvs: number; // intra-episode SEGMENTS (depth)
  podEpisodes: number; // distinct EPISODES = the honest "N conversations" count
  podShows: number; // distinct shows across those episodes
  xSharers: number;
  articleCount: number; // drug: papers; topic: papers in the cluster
  clinicianCount: number; // paper: distinct clinicians who shared; topic: distinct doctors
  topLikes: number;
  podcast: BriefingPod[]; // evidence — the web derives the ONE lead card from these; sheet shows all
  posts: BriefingSharer[];
  publisherPosts?: BriefingSharer[];
  otherPosts?: BriefingSharer[];
  papers: BriefingPaper[];
  drugId: string | null; // drug stories → the Drugs board row
  stance?: BriefingStance | null; // drug stories only: directional takes detected (null / thin otherwise)
  fp?: string; // evidence fingerprint (identities only) — powers "Since your last read" NEW/UPDATED
  subAreas?: string[]; // within-area sub-indications this story touches
  congress?: boolean; // touches the active congress
};

// "This week's guests" — clinicians the field invited onto podcasts. Box score: recent form
// (thisWeek) beside lifetime career appearances in this area, deduped across syndicated feeds.
export type BriefingGuest = {
  name: string;
  affiliation: string | null;
  verified: boolean; // identified US clinician (has NPI)
  avatar?: string | null; // their X profile image via people.x_source_id (absent on pre-2026-07-24 snapshots)
  thisWeek: number;
  career: number;
  shows: string[];
  episodes: { title: string; audioUrl: string | null; sourceUrl?: string | null; durationSeconds?: number | null; show: string | null; showArt: string | null; description: string | null; episodeId?: string | null; recordingKey?: string | null }[]; // this-window appearances, tap to listen (recordingKey keeps syndicated copies together without collapsing same-title recordings)
  subAreas?: string[];
  congress?: boolean;
};

// "This week on the podcasts" — this-week area episodes the drug movers don't already surface
// (untracked-topic blind spot). Same card shape as a guest's episode.
export type BriefingEpisodeAmplifier = { name: string; handle: string | null; avatar: string | null; isQuote: boolean; text: string | null; likes: number; announcementId?: string | null; tweetUrl?: string | null };
export type BriefingEpisode = { title: string; show: string | null; showArt: string | null; audioUrl: string | null; sourceUrl?: string | null; durationSeconds?: number | null; description: string | null; publishedAt: string; episodeId?: string; subAreas?: string[]; congress?: boolean; featured?: boolean; convCount?: number ; amplifiers?: BriefingEpisodeAmplifier[]; announcements?: BriefingSharer[] };

// One source-anchored hero card (spec: one card = one editorial proposition anchored to one
// identifiable source object). Server-authored; clients render, never re-rank.
export type HeroSupportPost = {
  name: string; handle: string | null; avatar: string | null;
  tweetUrl: string | null; text: string | null;
  likes: number; retweets: number; quotes: number; views: number;
  repostedBy?: { name: string; handle: string | null; avatar: string | null; tweetUrl: string | null }[];
  sourceLane?: "clinician" | "publisher" | "other";
  original?: { name: string; handle: string | null; avatar: string | null; tweetUrl: string | null };
};
export type HeroSupportLink = {
  kind: "article" | "paper" | "episode"; id: string; title: string; url: string;
  sourceLabel: string; description?: string | null; audioUrl?: string | null; durationSeconds?: number | null;
  relationshipType: string; occurredAt: string | null;
};
export type HeroSupportBundle = {
  clinicianPosts: HeroSupportPost[]; publisherPosts: HeroSupportPost[]; otherPosts?: HeroSupportPost[]; links: HeroSupportLink[];
};
export type HeroConversationSpan = {
  authoredClinicians: number;
  spanDays: number;
  firstTouchAt: string | null;
  lastTouchAt: string | null;
};
export type HeroCard = {
  /** Mornings-readable source text (canvasmd briefing, 2026-12-22); see EditorialArticle.leadReadable. */
  leadReadable?: boolean;
  areas?: string[];
  studySetting?: "preclinical" | null;
  publicationClass?: "research" | "review" | "commentary" | "preprint" | "guideline" | "unknown";
  sourceExcerpt?: string | null;
  id: string; // anchor-derived, stable across builds
  kind: "paper" | "episode" | "event" | "thread" | "readout" | "development" | "trial_milestone";
  anchorId: string;
  headline: string;
  why: string; // server-authored source activity line
  sourceLabel: string;
  url: string | null;
  startMs?: number | null; // episode: audio receipt, from the SAME gloss as the excerpt
  durationSeconds?: number | null;
  momentStartMs?: number[]; // episode: EXACT selected-moment refs — resolve receipts, never re-select
  amplifiers?: BriefingEpisodeAmplifier[];
  announcements?: HeroSupportPost[];
  excerpt?: string | null;
  excerptVerbatim?: boolean;
  drugTags?: string[];
  subAreas?: string[];
  congress?: boolean;
  nct?: string | null;
  doi?: string | null;
  /** Reader identity supplied by the engine only after exact retained-source resolution. */
  canonicalArticleId?: string;
  /** Frozen evidence membership; it is not a paper-identity key. */
  articleIds?: string[];
  // CANONICAL ACTION DATE (YYYY-MM-DD) on `event` / `readout` cards — the day the regulator acted,
  // server-authored from the anchor's own occurred_on. This is the ONLY date any surface may show
  // for the development: the All rail's absolute stamp and the card's "Nd ago" both derive from it.
  // Never date one of these cards from `support` — support is coverage of the act, not the act.
  occurredOn?: string | null;
  siblings?: { kind: string; label: string; url?: string | null }[];
  support?: HeroSupportBundle; // exact receipts only; never a ranking input
  conversation?: HeroConversationSpan;
};

export type BriefingData = {
  area: string;
  areas: string[]; // switcher options
  windowDays: number;
  generatedAt: string;
  recap: string | null; // editorial "the week in a sentence" (AI, grounded in movers + events)
  headline: string | null; // short 3-6 word editorial cover line (AI)
  events: BriefingEvent[]; // regulatory rail (approvals)
  movers: BriefingMover[]; // the ranked drug spine (the "Drugs" tab)
  mode?: "hero" | "legacy"; // central activation resolution — set by the briefing edge fn read path
  buildId?: string | null; // frozen build identity when mode==="hero"
  heroCandidates?: { cards: HeroCard[]; tieCount: number; receipts?: BriefingPod[] }; // source-anchored hero (additive)
  topKols: BriefingKol[]; // "Most active on X" section
  topArticles: BriefingArticle[]; // "What the field is reading" section
  trials: BriefingTrial[]; // "Trials moving" section (CT.gov)
  readoutWatch?: ReadoutWatchCard[]; // ADDITIVE — registry-anchored anticipation rail (trial-stories Phase 1)
  guests?: BriefingGuest[]; // ADDITIVE — "This week's guests" box score (optional: old snapshots omit it)
  hosts?: BriefingGuest[]; // ADDITIVE — working-clinician hosts this week (pro_interview networks excluded); Voices rail
  episodes?: BriefingEpisode[]; // ADDITIVE — "This week on the podcasts" episode rail (optional: old snapshots omit it)
  topStories?: BriefingStory[]; // ADDITIVE — the atom-agnostic hero (optional: old snapshots omit it)
  topics?: BriefingTopic[]; // ADDITIVE — the topic atoms
  subAreas?: BriefingSubArea[]; // ADDITIVE — sub-indication switcher options (GU-first); absent for single-disease areas
  congress?: BriefingCongress; // ADDITIVE — the active congress, when one is in window for this area
  proseFp?: string; // ADDITIVE — area-level evidence fingerprint (prose stability)
};

// Per-reader seen-state for "Since your last read": storyId -> the evidence fingerprint that
// was on the story when the reader last actually viewed it (screen shown / scrolled into view).
export type SeenMap = Record<string, string>;


// ---- The Daily Readout (one global edition/day; All-oncology tab) ----------
// `id`/`slug`/`teaser` are ADDITIVE and optional — stamped by the daily-readout generator so
// each item gets its own `/r/<slug>` post page. `teaser` is a public-safe one-liner (no names,
// no verbatim source); `line`/`sub` stay signed-in-only. Old payloads without them degrade.
export type DailyItem = { title: string; line?: string | null; sub?: string | null; url?: string | null; areas?: string[]; meta?: string | null; id?: string | null; slug?: string | null; teaser?: string | null };
export type DailyConversationReaction = {
  postId: string; sourceId: string; name: string; handle: string; text: string; url: string;
  likes: number; postedAt?: string | null; areas: string[]; sourceAreas?: string[]; referenceAreas?: string[]; translatedFrom?: string | null;
  fullText?: string | null; // additive: complete retained post text when the producer can hydrate it
  textTruncated?: boolean; // additive: true when `text` remains only an archived excerpt
  quotedContext?: { url?: string | null; title?: string | null; text?: string | null; description?: string | null };
};
export type DailyConversationStory = {
  id: string;
  anchor: { id: string; kind: string; title: string; label: string; url: string };
  sources: { label: string; url: string }[];
  areas: string[];
  reactions: DailyConversationReaction[];
};
export type DailyParagraph = {
  head?: string | null;
  text: string;
  refs?: { label: string; url: string }[] | null;
  storyIds?: string[];
};
export type DailyReadout = {
  date: string;
  lead: string | null; // the ONLY model prose — digit-banned, validated server-side
  payload: { sections: { key: string; title: string; items: DailyItem[] }[]; narrative?: (DailyParagraph & { areas: string[] })[] | null;
    coverage?: { label: string; scope: string; since: string; rollingReadoutDays: number };
    editions?: Record<string, { lead: string | null; paragraphs: DailyParagraph[] }> | null;
    conversationStories?: DailyConversationStory[] };
  generated_at?: string;
};
