/**
 * Jest stand-in for react-native-reorderable-list (its gesture refs need native code): each list renders
 * its items as a plain column, and every render's props are recorded so a test can call `onReorder`.
 * Use: jest.mock('react-native-reorderable-list', () => jest.requireActual('@test/support/reorderable-list-mock')).
 */
import { Fragment, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';

type ListProps = {
  data: { id: string }[];
  renderItem: (info: { item: unknown; index: number }) => ReactElement;
  keyExtractor: (item: unknown) => string;
  onReorder: (e: { from: number; to: number }) => void;
  panGesture?: unknown;
};

/** The props of every list render, in order (find one with `listHolding`). */
export const renderedLists: ListProps[] = [];

export const ScrollViewContainer = ScrollView;

export const NestedReorderableList = (props: ListProps) => {
  renderedLists.push(props);
  return (
    <View>
      {props.data.map((item, index) => (
        <Fragment key={props.keyExtractor(item)}>{props.renderItem({ item, index })}</Fragment>
      ))}
    </View>
  );
};

export const useReorderableDrag = () => () => undefined;

/** The latest rendered list whose data holds the note `id`. */
export const listHolding = (id: string): ListProps => {
  const found = [...renderedLists].reverse().find((l) => l.data.some((n) => n.id === id));
  if (!found) throw new Error(`no reorderable list holds ${id}`);
  return found;
};
