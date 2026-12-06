import { z } from 'astro/zod';
import { buildDecapConfig, type DecapConfigOptions } from './decap-config.js';
import type { ContentTypeDef, SingletonDef, DecapField } from './types.js';

const schemaDocument = (schema: z.ZodType) => z.toJSONSchema(schema, { io: 'input' });
type SchemaNode = Exclude<NonNullable<ReturnType<typeof schemaDocument>['properties']>[string], boolean>;
type Mapping<D> = { readonly schema: z.ZodType; readonly definition: D };
export type SchemaDecapConfigOptions = Omit<DecapConfigOptions, 'contentTypes' | 'singletons'> & {
    readonly contentTypes: readonly Mapping<ContentTypeDef>[];
    readonly singletons?: readonly Mapping<SingletonDef>[];
};

function fail(path: string, issue: string): never {
    throw new Error(`CMS schema mapping "${path}": ${issue}`);
}

function assertSupported(node: SchemaNode, path: string) {
    const allowed = new Set(['$schema', 'type', 'properties', 'required', 'additionalProperties', 'items',
        'enum', 'const', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'default', 'format']);
    for (const key of Object.keys(node)) if (!allowed.has(key)) fail(path, `unsupported exported constraint ${key}`);
}

function compile(node: SchemaNode, editor: DecapField, required: boolean, path: string): DecapField {
    assertSupported(node, path);
    const { fields, field, pattern, ...metadata } = editor;
    if (node.const !== undefined) {
        if (editor.widget !== 'hidden' || editor.default !== node.const) fail(path, 'literal requires a matching hidden field');
        return metadata;
    }
    if (editor.widget === 'hidden') {
        if (editor.default === undefined || !node.enum?.includes(editor.default)) fail(path, 'hidden default must belong to the schema enum');
        return metadata;
    }
    if (node.type === 'boolean') {
        if (editor.widget !== 'boolean') fail(path, 'expected a boolean widget');
        if (node.default !== undefined) fail(path, 'schema defaults require explicit custom editor configuration');
        // The legacy builder initializes unchecked controls and marks them optional.
        return { ...metadata, required };
    }
    if (node.default !== undefined || editor.default !== undefined) fail(path, 'defaults require explicit custom editor configuration');
    if ((editor.required !== false) !== required) fail(path, 'required/optional mapping differs from the schema');
    switch (node.type) {
        case 'object':
            if (editor.widget !== 'object') fail(path, 'expected an object widget');
            return { ...metadata, fields: compileFields(node, fields ?? [], path) };
        case 'array': {
            if (editor.widget !== 'list' || !node.items || typeof node.items === 'boolean' || Array.isArray(node.items)) {
                fail(path, 'expected a mapped homogeneous list');
            }
            if (node.items.type === 'object') return { ...metadata, fields: compileFields(node.items, fields ?? [], path + '[]') };
            if (!field) fail(path, 'list item editor mapping is missing');
            return { ...metadata, field: compile(node.items, field, true, path + '[]') };
        }
        case 'string': {
            if (node.format === 'date') {
                if (editor.widget !== 'datetime' || editor.format !== 'YYYY-MM-DD' || editor.time_format !== false) {
                    fail(path, 'date-only string requires a YYYY-MM-DD picker without time');
                }
            } else if (node.format) {
                fail(path, `unsupported string format ${node.format}`);
            } else if (node.enum) {
                if (editor.widget !== 'select') fail(path, 'expected a select widget');
                const options = editor.options?.map(option => typeof option === 'string' ? option : option.value);
                if (!options || options.length !== node.enum.length || options.some((value, index) => value !== node.enum![index])) {
                    fail(path, 'select options differ from the schema');
                }
            } else if (!['string', 'text'].includes(editor.widget)) fail(path, 'expected a string/text widget');
            // Existing builders add a whitespace guard; replace that known guard with the authoritative pattern.
            const composed = node.pattern === undefined ? undefined : `^(?=[\\s\\S]*\\S)[\\s\\S]*?(?:${node.pattern})`;
            if (pattern && pattern[0] !== '\\S' && pattern[0] !== node.pattern && pattern[0] !== composed) {
                fail(path, 'editor pattern differs from the schema');
            }
            if (node.maxLength !== undefined || (node.minLength !== undefined && node.minLength > 1)) {
                fail(path, 'string length constraints beyond nonempty require custom editor configuration');
            }
            return { ...metadata, ...(node.pattern ? { pattern: [node.pattern, pattern?.[1] ?? 'Value does not match the content schema.'] } : {}) };
        }
        case 'integer':
        case 'number':
            if (editor.widget !== 'number' || (editor.value_type === 'int') !== (node.type === 'integer')) {
                fail(path, 'number widget integer/float semantics differ from the schema');
            }
            if (editor.min !== undefined && editor.min !== node.minimum) fail(path, 'editor minimum differs from the schema');
            if (editor.max !== undefined && editor.max !== node.maximum) fail(path, 'editor maximum differs from the schema');
            return { ...metadata, ...(node.minimum !== undefined ? { min: node.minimum } : {}),
                ...(node.maximum !== undefined ? { max: node.maximum } : {}) };
        default: return fail(path, `unsupported property type ${String(node.type)}`);
    }
}

function compileFields(node: SchemaNode, fields: readonly DecapField[], path: string): readonly DecapField[] {
    assertSupported(node, path);
    if (node.type !== 'object' || node.additionalProperties !== false) fail(path, 'expected a strict object schema');
    if (node.default !== undefined) fail(path, 'schema defaults require explicit custom editor configuration');
    const properties = node.properties ?? {};
    const seen = new Set<string>();
    const result = fields.map(editor => {
        if (seen.has(editor.name)) fail(path + '.' + editor.name, 'duplicate editor mapping');
        seen.add(editor.name);
        // Markdown body belongs to Astro's render pipeline, not frontmatter.
        if (editor.name === 'body' && editor.widget === 'markdown' && !properties.body) return editor;
        const property = Object.hasOwn(properties, editor.name) ? properties[editor.name] : undefined;
        if (!property || typeof property === 'boolean') fail(path + '.' + editor.name, 'editor field is not declared in the schema');
        return compile(property, editor, node.required?.includes(editor.name) ?? false, path + '.' + editor.name);
    });
    for (const name of Object.keys(properties)) if (!seen.has(name)) fail(path + '.' + name, 'editor mapping is missing');
    return result;
}

/** Exported editor constraints are a subset: custom refinements still run only in the authoritative core/site schema. */
export function buildSchemaDecapConfig(options: SchemaDecapConfigOptions) {
    const { contentTypes, singletons = [], ...settings } = options;
    const names = new Set<string>();
    for (const { definition } of contentTypes) {
        if (definition.variants) fail(definition.name, 'variant mappings require custom editor configuration');
        const locales = definition.locales && definition.locales.length > 1 ? definition.locales : [undefined];
        for (const locale of locales) {
            const name = locale === undefined ? definition.name : `${definition.name}_${locale}`;
            if (names.has(name)) fail(name, 'duplicate collection mapping');
            names.add(name);
        }
    }
    const singletonNames = new Set<string>();
    for (const { definition } of singletons) {
        if (singletonNames.has(definition.name)) fail(definition.name, 'duplicate singleton mapping');
        singletonNames.add(definition.name);
    }
    if (singletons.length && names.has('site_config')) fail('site_config', 'collection conflicts with singleton collection');
    const config = buildDecapConfig({
        ...settings, contentTypes: contentTypes.map(mapping => mapping.definition),
        singletons: singletons.map(mapping => mapping.definition),
    });
    return {
        ...config,
        collections: config.collections.map(collection => {
            if ('folder' in collection) {
                const mapping = contentTypes.find(({ definition }) => collection.name === definition.name
                    || definition.locales?.some(locale => collection.name === `${definition.name}_${locale}`));
                if (!mapping || mapping.definition.variants) fail(collection.name, 'variant mappings require custom editor configuration');
                return { ...collection, fields: compileFields(schemaDocument(mapping.schema), collection.fields, collection.name) };
            }
            return { ...collection, files: collection.files.map(file => {
                const mapping = singletons.find(({ definition }) => definition.name === file.name);
                if (!mapping) fail(file.name, 'singleton schema is missing');
                return { ...file, fields: compileFields(schemaDocument(mapping.schema), file.fields, file.name) };
            }) };
        }),
    };
}
