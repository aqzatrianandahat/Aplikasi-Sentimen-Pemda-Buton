export interface NewsArticle {
  source: string;
  keywords_matched: string;
  title: string;
  date: string;
  link: string;
  content: string;
  sentiment: 'Positif' | 'Negatif' | 'Netral';
  strategy?: string;
}

export interface ApiStatus {
  data: NewsArticle[];
  status: 'idle' | 'scraping' | 'completed' | 'error';
  progress: {
    processed: number;
    total: number;
  };
  lastUpdated: string | null;
}
