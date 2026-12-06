export type DemoScenario = {
  accent: string;
  eyebrow: string;
  id: string;
  title: string;
};

// Story navigation metadata. Each id anchors to the matching figure in
// WaitlistPage's STORY_VISUALS grid, which presents the scenarios as rendered
// product images rather than replayed message threads.
export const WAITLIST_SCENARIOS: DemoScenario[] = [
  { id: 'comment-bridge', accent: '#c4f500', eyebrow: 'Comment Bridge', title: 'A comment becomes a qualified conversation' },
  { id: 'moderation', accent: '#f2c14e', eyebrow: 'Moderation + Anti-Spam', title: 'Keep the public wall and inbox clean' },
  { id: 'urgence', accent: '#ff6b6b', eyebrow: 'Urgence Protocol', title: 'Frustration reaches a human with context' },
  { id: 'soul', accent: '#70d6ff', eyebrow: 'Anticipatory Soul', title: 'Follow up when there is a useful next step' },
  { id: 'voice', accent: '#b8f2e6', eyebrow: 'Voice Protocol', title: 'Reply naturally when customers use voice' },
  { id: 'tools', accent: '#d4af37', eyebrow: 'Connected Tools', title: 'Turn a conversation into an approved order' },
];
