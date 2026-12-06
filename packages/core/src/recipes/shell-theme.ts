import { z } from 'astro/zod';

const color = z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i, 'Expected a hexadecimal CSS color');
const colors = z.strictObject({
    surface: color.optional(), onSurface: color.optional(), surfaceMuted: color.optional(),
    primary: color.optional(), onPrimary: color.optional(), border: color.optional(),
    muted: color.optional(), danger: color.optional(), onDanger: color.optional(),
    accent: color.optional(), link: color.optional(),
});
const fonts = z.array(z.string().trim().regex(/^[a-z\d][a-z\d _-]*$/i, 'Expected a font family name')).min(1).max(10);
export const shellThemeSchema = z.strictObject({
    light: colors.optional(),
    dark: colors.optional(),
    fonts: z.strictObject({ sans: fonts.optional(), mono: fonts.optional() }).optional(),
});

export function shellThemeCss(theme: z.infer<typeof shellThemeSchema>): string {
    const declarations = (values: z.infer<typeof colors> = {}) => Object.entries(values)
        .flatMap(([key, value]) => value === undefined ? [] : [`  --ew-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value};`]).join('\n');
    const genericFonts = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'cursive', 'fantasy', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded']);
    const fontDeclarations = Object.entries(theme.fonts ?? {}).flatMap(([key, families]) => families === undefined ? [] : [
        `  --ew-font-${key}: ${families.map((family) => genericFonts.has(family.toLowerCase()) ? family.toLowerCase() : JSON.stringify(family)).join(', ')};`,
    ]).join('\n');
    const light = [declarations(theme.light), fontDeclarations].filter(Boolean).join('\n');
    const dark = declarations(theme.dark);
    return [
        ...(light ? [`:root, :root[data-theme="light"] {\n${light}\n}`] : []),
        ...(dark ? [
            `:root[data-theme="dark"] {\n${dark}\n}`,
            `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${dark}\n  }\n}`,
        ] : []),
    ].join('\n\n') + '\n';
}
