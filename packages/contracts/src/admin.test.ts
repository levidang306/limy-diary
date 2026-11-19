import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import {
  ADMIN_DATA_SCHEMAS,
  ADMIN_FORBIDDEN_FIELD_PATTERN,
  adminCan,
  adminConfigUpdateSchema,
  adminUserDetailSchema,
} from './admin.js';
import { CONFIG_DEFINITIONS, CONFIG_KEYS } from './config.js';

/** Every property name reachable in a Zod schema (objects, arrays, unions, wrappers, records). */
function fieldNames(schema: z.ZodType, path = ''): string[] {
  const def = (schema as unknown as { _zod: { def: Record<string, unknown> } })._zod.def;
  const walk = (s: unknown, p: string) => fieldNames(s as z.ZodType, p);
  switch (def.type) {
    case 'object':
      return Object.entries(def.shape as Record<string, z.ZodType>).flatMap(([k, v]) => [
        `${path}.${k}`,
        ...walk(v, `${path}.${k}`),
      ]);
    case 'array':
      return walk(def.element, `${path}[]`);
    case 'nullable':
    case 'optional':
    case 'default':
    case 'readonly':
    case 'catch':
    case 'prefault':
    case 'nonoptional':
      return walk(def.innerType, path);
    case 'union':
      return (def.options as z.ZodType[]).flatMap((o) => walk(o, path));
    case 'record':
      return [...walk(def.keyType, `${path}{key}`), ...walk(def.valueType, `${path}{}`)];
    case 'pipe':
      return [...walk(def.in, path), ...walk(def.out, path)];
    default:
      return [];
  }
}

describe('admin contracts', () => {
  it('no admin response schema has a field that could carry diary content or keys', () => {
    const offenders: string[] = [];
    let total = 0;
    for (const [name, schema] of Object.entries(ADMIN_DATA_SCHEMAS)) {
      const fields = fieldNames(schema as z.ZodType);
      total += fields.length;
      for (const f of fields) {
        const leaf = f
          .split('.')
          .at(-1)!
          .replace(/\[\]|\{\}|\{key\}/g, '');
        if (ADMIN_FORBIDDEN_FIELD_PATTERN.test(leaf)) offenders.push(`${name}${f}`);
      }
    }
    expect(offenders).toEqual([]);
    expect(total).toBeGreaterThan(100); // the walker really sees the schemas
  });

  it('the walker would catch a forbidden field nested in a list', () => {
    const leaky = adminUserDetailSchema.extend({
      devices: adminUserDetailSchema.shape.devices.element
        .extend({ wrappedDek: adminUserDetailSchema.shape.email })
        .array(),
    });
    expect(fieldNames(leaky).some((f) => ADMIN_FORBIDDEN_FIELD_PATTERN.test(f))).toBe(true);
  });

  it('follows the capability matrix', () => {
    expect(adminCan('SUPER_ADMIN', 'manageAdmins')).toBe(true);
    expect(adminCan('SUPPORT', 'suspendUsers')).toBe(true);
    expect(adminCan('SUPPORT', 'deleteUsers')).toBe(false);
    expect(adminCan('ANALYST', 'viewUsers')).toBe(false);
    expect(adminCan('ANALYST', 'viewStats')).toBe(true);
    expect(adminCan('SUPPORT', 'viewAuditLog')).toBe(false);
  });

  it('config defaults satisfy their own schemas', () => {
    for (const key of CONFIG_KEYS) {
      const d = CONFIG_DEFINITIONS[key];
      expect(d.schema.safeParse(d.default).success, key).toBe(true);
    }
    expect(adminConfigUpdateSchema.safeParse({ value: { nested: true } }).success).toBe(false);
  });
});
