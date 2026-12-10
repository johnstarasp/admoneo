/**
 * Jest stand-in for react-native-reorderable-list (its gesture refs need native code): each list renders
 * its items as a plain column, and every render's props are recorded so a test can call `onReorder`.
 * Use: jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock')).
 */
import { Fragment, type ComponentType, type ReactElement } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';

/** An item is found by its own `id`, or by the `id` of the note it carries (a flat list of headers and notes). */
type Item = { id?: string; note?: { id: string } };

type ListProps = {
  data: Item[];
  renderItem: (info: { item: unknown; index: number }) => ReactElement;
  keyExtractor: (item: unknown) => string;
  onReorder: (e: { from: number; to: number }) => void;
  panGesture?: unknown;
  dragEnabled?: boolean;
};

type ScrollingListProps = ListProps &
  ScrollViewProps & {
    ListHeaderComponent?: ReactElement | ComponentType | null;
    ListEmptyComponent?: ReactElement | ComponentType | null;
  };

/** The props of every list render, in order (find one with `listHolding`). */
export const renderedLists: ListProps[] = [];

export const ScrollViewContainer = ScrollView;

const Rows = ({ data, renderItem, keyExtractor }: ListProps) =>
  data.map((item, index) => <Fragment key={keyExtractor(item)}>{renderItem({ item, index })}</Fragment>);

export const NestedReorderableList = (props: ListProps) => {
  renderedLists.push(props);
  return (
    <View>
      <Rows {...props} />
    </View>
  );
};

const element = (c: ReactElement | ComponentType | null | undefined) => {
  if (!c) return null;
  if (typeof c === 'function') {
    const C = c;
    return <C />;
  }
  return c as ReactElement;
};

/** The scrolling list: a ScrollView with the header, the rows (or the empty element), like a FlatList. */
const ReorderableList = ({ ListHeaderComponent, ListEmptyComponent, ...props }: ScrollingListProps) => {
  renderedLists.push(props);
  return (
    <ScrollView {...props}>
      {element(ListHeaderComponent)}
      {props.data.length > 0 ? <Rows {...props} /> : element(ListEmptyComponent)}
    </ScrollView>
  );
};
export default ReorderableList;

export const useReorderableDrag = () => () => undefined;

const holds = (item: Item, id: string) => item.id === id || item.note?.id === id;

/** The latest rendered list whose data holds the note `id`. */
export const listHolding = (id: string): ListProps => {
  const found = [...renderedLists].reverse().find((l) => l.data.some((n) => holds(n, id)));
  if (!found) throw new Error(`no reorderable list holds ${id}`);
  return found;
};

/** Where the note `id` sits in that list's data (a flat index, headers included). */
export const flatIndexOf = (id: string): number => listHolding(id).data.findIndex((n) => holds(n, id));
