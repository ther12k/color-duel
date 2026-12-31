export interface Ads {
  readonly enabled: boolean;
  requestRewarded(): Promise<{ status: 'unavailable' | 'dismissed' }>;
}

export const sliceAds: Ads = {
  enabled: false,
  async requestRewarded() { return { status: 'unavailable' }; },
};
