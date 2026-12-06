import { z } from 'astro/zod';
import { currencyCodeSchema } from '../i18n/locale-inputs.js';
import type {
  Article,
  Event,
  Image,
  ImageSource,
  Organization,
  Page,
  Person,
  Product,
} from './types.js';

export interface JsonLdContext {
  url: string;
  siteUrl: string;
  inLanguage?: string;
}

interface JsonLdBase<T extends string> {
  '@context': 'https://schema.org';
  '@type': T;
  inLanguage?: string;
}

export interface JsonLdWebPage extends JsonLdBase<'WebPage'> {
  name: string;
  description: string;
  url: string;
}

export type ArticleType = 'Article' | 'NewsArticle' | 'BlogPosting';
export interface JsonLdArticle extends JsonLdBase<ArticleType> {
  name: string;
  headline: string;
  description?: string;
  image?: string;
  url: string;
  datePublished: string;
  dateModified?: string;
  author?: { '@type': 'Person'; name: string };
}

export type EventType = 'Event' | 'SportsEvent';
export interface JsonLdEvent extends JsonLdBase<EventType> {
  name: string;
  description?: string;
  image?: string;
  url: string;
  startDate: string;
  endDate?: string;
  location?: { '@type': 'Place'; name: string };
}

export type OrganizationType = 'Organization' | 'SportsOrganization';
export interface JsonLdOrganization extends JsonLdBase<OrganizationType> {
  name: string;
  logo: string;
  url?: string;
  description?: string;
}

export interface JsonLdPerson extends JsonLdBase<'Person'> {
  name: string;
  description?: string;
  image?: string;
  email?: string;
}

export type ProductType = 'Product' | 'Motorcycle';
export interface JsonLdProduct extends JsonLdBase<ProductType> {
  name: string;
  description?: string;
  image: string;
  url: string;
  offers?: JsonLdProductOffer;
  review?: JsonLdProductReview;
  aggregateRating?: JsonLdProductAggregateRating;
}

const nonBlank = z.string().refine((value) => value.trim().length > 0, 'Must not be blank');
const ratingShape = {
  ratingValue: z.number().finite(),
  bestRating: z.number().finite().optional(),
  worstRating: z.number().finite().optional(),
};
const validRating = (rating: { ratingValue: number; bestRating?: number; worstRating?: number }) => {
  const worst = rating.worstRating ?? 1;
  const best = rating.bestRating ?? 5;
  return worst < best && rating.ratingValue >= worst && rating.ratingValue <= best;
};
const ratingSchema = z.object({ '@type': z.literal('Rating'), ...ratingShape }).strict()
  .refine(validRating, 'Rating must lie within worstRating and bestRating (defaults: 1 and 5)');
const offerSchema = z.object({
  '@type': z.literal('Offer'),
  price: z.number().finite().nonnegative(),
  priceCurrency: currencyCodeSchema.optional(),
}).strict();
const reviewSchema = z.object({
  '@type': z.literal('Review'),
  author: z.object({
    '@type': z.enum(['Person', 'Organization']),
    name: nonBlank.refine((value) => value.length < 100, 'Review author name must be shorter than 100 characters'),
  }).strict(),
  reviewRating: ratingSchema,
  reviewBody: nonBlank.optional(),
}).strict();
const aggregateRatingSchema = z.object({
  '@type': z.literal('AggregateRating'),
  ...ratingShape,
  ratingCount: z.number().int().positive().optional(),
  reviewCount: z.number().int().positive().optional(),
}).strict()
  .refine(validRating, 'Rating must lie within worstRating and bestRating (defaults: 1 and 5)')
  .refine((value) => value.ratingCount !== undefined || value.reviewCount !== undefined,
    'aggregateRating requires ratingCount or reviewCount');

export type JsonLdProductOffer = z.input<typeof offerSchema>;
export type JsonLdProductReview = z.input<typeof reviewSchema>;
export type JsonLdProductAggregateRating = z.input<typeof aggregateRatingSchema>;

type ProductSnippetData = {
  offers?: JsonLdProductOffer;
  review?: JsonLdProductReview;
  aggregateRating?: JsonLdProductAggregateRating;
} & (
  | { offers: JsonLdProductOffer }
  | { review: JsonLdProductReview }
  | { aggregateRating: JsonLdProductAggregateRating }
);

export type JsonLdProductOptions =
  | { type: ProductType; profile?: 'schema-org' }
  | ({ type: 'Product'; profile: 'google-product-snippet' } & ProductSnippetData);

const productSnippetOptionsSchema = z.object({
  type: z.literal('Product'),
  profile: z.literal('google-product-snippet'),
  offers: offerSchema.optional(),
  review: reviewSchema.optional(),
  aggregateRating: aggregateRatingSchema.optional(),
}).strict().refine(
  (value) => value.offers !== undefined || value.review !== undefined || value.aggregateRating !== undefined,
  'Google Product snippets require offers, review or aggregateRating; use schema-org for generic markup',
);

const absolute = (value: string, siteUrl: string): string => new URL(value, siteUrl).toString();

function imageUrl(image: Pick<Image, 'src'>, siteUrl: string): string;
function imageUrl(image: Pick<Image, 'src'> | undefined, siteUrl: string): string | undefined;
function imageUrl(image: Pick<Image, 'src'> | undefined, siteUrl: string): string | undefined {
  if (!image) return undefined;
  const src: ImageSource = image.src;
  return absolute(typeof src === 'string' ? src : src.src, siteUrl);
}

// Absent optional values must be absent keys, not `undefined`-valued ones.
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const head = <T extends string>(type: T, ctx: JsonLdContext): JsonLdBase<T> =>
  compact({ '@context': 'https://schema.org' as const, '@type': type, inLanguage: ctx.inLanguage });

export const jsonLd = {
  page(page: Page, ctx: JsonLdContext): JsonLdWebPage {
    return compact({
      ...head('WebPage', ctx),
      name: page.title,
      description: page.description,
      url: absolute(ctx.url, ctx.siteUrl),
    });
  },

  article(article: Article, ctx: JsonLdContext, opts: { type: ArticleType }): JsonLdArticle {
    return compact({
      ...head(opts.type, ctx),
      name: article.title,
      headline: article.title,
      description: article.description,
      image: imageUrl(article.image, ctx.siteUrl),
      url: absolute(ctx.url, ctx.siteUrl),
      datePublished: article.datePublished.toISOString(),
      dateModified: article.dateModified?.toISOString(),
      author: article.author === undefined ? undefined : { '@type': 'Person' as const, name: article.author },
    });
  },

  event(event: Event, ctx: JsonLdContext, opts: { type: EventType }): JsonLdEvent {
    return compact({
      ...head(opts.type, ctx),
      name: event.title,
      description: event.description,
      image: imageUrl(event.image, ctx.siteUrl),
      url: absolute(ctx.url, ctx.siteUrl),
      startDate: event.startDate.toISOString(),
      endDate: event.endDate?.toISOString(),
      location: event.location === undefined ? undefined : { '@type': 'Place' as const, name: event.location },
    });
  },

  organization(org: Organization, ctx: JsonLdContext, opts: { type: OrganizationType }): JsonLdOrganization {
    return compact({
      ...head(opts.type, ctx),
      name: org.name,
      logo: imageUrl(org.logo, ctx.siteUrl),
      url: org.url === undefined ? undefined : absolute(org.url, ctx.siteUrl),
      description: org.description,
    });
  },

  person(person: Person, ctx: JsonLdContext): JsonLdPerson {
    return compact({
      ...head('Person', ctx),
      name: person.name,
      description: person.role,
      image: imageUrl(person.image, ctx.siteUrl),
      email: person.email,
    });
  },

  /** Generic Schema.org by default. The opt-in snippet profile checks data, not Google eligibility. */
  product(product: Product, ctx: JsonLdContext, opts: JsonLdProductOptions): JsonLdProduct {
    let snippetData: Partial<ProductSnippetData> = {};
    if (opts.profile !== undefined && opts.profile !== 'schema-org') {
      const { offers, review, aggregateRating } = productSnippetOptionsSchema.parse(opts);
      z.object({ name: nonBlank }).parse({ name: product.title });
      snippetData = compact({ offers, review, aggregateRating });
    }
    return compact({
      ...head(opts.type, ctx),
      name: product.title,
      description: product.description,
      image: imageUrl(product.image, ctx.siteUrl),
      url: absolute(ctx.url, ctx.siteUrl),
      ...snippetData,
    });
  },
};
