import { apiGet } from './api';
import { API_LANGUAGE } from './greenAreas';
import type { Language } from '../types/language';
import type { Article, ArticleSummary, EditorialTopic } from '../types/greenArea';

// Contenido editorial de flora y zonas verdes (NM-08): `/editorial` del backend.

interface ArticlesResponse {
  returned: number;
  articles: ArticleSummary[];
}

export interface ArticleFilter {
  topic?: EditorialTopic | null;
  /** Identificador de la zona verde (`groupSlug`) a la que se refiere. */
  group?: string | null;
}

const articlesCache = new Map<string, Promise<ArticleSummary[]>>();
const articleCache = new Map<string, Promise<Article>>();

export function resetEditorialCache(): void {
  articlesCache.clear();
  articleCache.clear();
}

export function fetchArticles(lang: Language, filter: ArticleFilter = {}, signal?: AbortSignal): Promise<ArticleSummary[]> {
  const params = new URLSearchParams({ lang: API_LANGUAGE[lang] });
  if (filter.topic) params.set('topic', filter.topic);
  if (filter.group) params.set('group', filter.group);
  const key = params.toString();
  const cached = articlesCache.get(key);
  if (cached) return cached;
  const request = apiGet<ArticlesResponse>(`/editorial?${key}`, signal).then((res) => res.articles);
  articlesCache.set(key, request);
  request.catch(() => articlesCache.delete(key));
  return request;
}

export function fetchArticle(slug: string, lang: Language, signal?: AbortSignal): Promise<Article> {
  const key = `${slug}:${API_LANGUAGE[lang]}`;
  const cached = articleCache.get(key);
  if (cached) return cached;
  const request = apiGet<Article>(`/editorial/${encodeURIComponent(slug)}?lang=${API_LANGUAGE[lang]}`, signal);
  articleCache.set(key, request);
  request.catch(() => articleCache.delete(key));
  return request;
}

/** true si el texto no está en el idioma de la app (se avisa al lector). */
export function isFallbackLanguage(articleLanguage: string, lang: Language): boolean {
  return articleLanguage !== API_LANGUAGE[lang];
}
