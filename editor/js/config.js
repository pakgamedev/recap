// Names, addresses and sizes used everywhere.

export const ORG = 'PakGameDev';
export const SITE = 'https://pakgamedev.com/recap/';
export const pageUrl = (year) => `${SITE}${year}/`;

/** Visitors choose between the first two. The last one is the picture shown with a pasted link. */
export const SIZES = {
  '1080x1350': { w: 1080, h: 1350, name: 'Portrait', use: 'Instagram, LinkedIn and Facebook posts', dir: 'feed' },
  '1080x1920': { w: 1080, h: 1920, name: 'Vertical', use: 'Stories, Reels and TikTok', dir: 'tall' },
  '1920x1008': { w: 1920, h: 1008, name: 'Link preview', use: 'the picture shown when a slide link is pasted', dir: 'link' },
};
