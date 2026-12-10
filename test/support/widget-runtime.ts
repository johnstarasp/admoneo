import * as swiftUi from '@expo/ui/swift-ui';
import * as modifiers from '@expo/ui/swift-ui/modifiers';

/**
 * The widget layouts run in the widget extension's own JS runtime, where only @expo/ui views and modifiers, the JSX
 * helpers and plain JS built-ins exist. `evaluateLayout` evaluates the compiled text the same way, failing on any
 * other name (a module constant or import would render a red box on the phone). Views come out as
 * `{ type, props }`, modifiers as `{ modifier, args }`.
 */
const BUILT_INS = new Set(['Date', 'Math', 'String', 'Number', 'Infinity', 'JSON', 'Array', 'Object', 'undefined']);
const JSX = new Set(['_jsx', '_jsxs', '_Fragment', 'React']);
const known = new Set([...Object.keys(swiftUi), ...Object.keys(modifiers)]);

export type LayoutNode = { type: string; props: Record<string, unknown> };

const runtime = new Proxy(
  {},
  {
    has: () => true,
    get: (_target, name) => {
      if (typeof name !== 'string') return undefined;
      if (BUILT_INS.has(name)) return (globalThis as Record<string, unknown>)[name];
      if (name === '_jsx' || name === '_jsxs') return (type: unknown, props: Record<string, unknown>) => ({ type, props });
      if (JSX.has(name)) return 'Fragment';
      if (!known.has(name)) throw new Error(`The widget layout uses "${name}", which the widget runtime does not have`);
      if (/^[A-Z]/.test(name)) return name; // a view: its name stands for it
      return (...args: unknown[]) => ({ modifier: name, args });
    },
  },
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the evaluated layout is untyped by nature
export const evaluateLayout = (layout: unknown): ((...args: any[]) => any) =>
  new Function('runtime', `with (runtime) { return (${String(layout)}); }`)(runtime);

/** Every string the tree shows, in order. */
export const texts = (node: unknown): string[] => {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(texts);
  const { props } = node as LayoutNode;
  return props ? texts(props.children) : [];
};

/** Every node of `type` in the tree. */
export const findAll = (node: unknown, type: string): LayoutNode[] => {
  if (node === null || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap((n) => findAll(n, type));
  const n = node as LayoutNode;
  if (!n.props) return [];
  return [...(n.type === type ? [n] : []), ...findAll(n.props.children, type)];
};

/** The argument of the tree's `widgetURL` modifier (the root's). */
export const widgetUrlOf = (node: LayoutNode): unknown =>
  (node.props.modifiers as { modifier: string; args: unknown[] }[] | undefined)?.find((m) => m.modifier === 'widgetURL')
    ?.args[0];
