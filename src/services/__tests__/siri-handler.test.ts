import { router } from 'expo-router';

import { routeSiri } from '../siri-handler';
import { getSiriSaved } from '../siri-saved';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() } }));

beforeEach(() => jest.clearAllMocks());

describe('routeSiri', () => {
  it('opens a new note, or replaces the one already open instead of stacking a second', () => {
    routeSiri({ to: 'newNote' }, '/');
    expect(router.push).toHaveBeenCalledWith('/note/new');
    routeSiri({ to: 'newNote' }, '/note/new');
    expect(router.replace).toHaveBeenCalledWith('/note/new');
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('opens New reminder filled in, replacing an open New reminder sheet', () => {
    routeSiri({ to: 'newReminder', text: 'Buy milk' }, '/reminder/new');
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/reminder/new', params: { text: 'Buy milk' } });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('goes Home and confirms what was saved', () => {
    routeSiri({ to: 'home', saved: { title: 'Call mom', at: 5 } }, '/notes');
    expect(router.navigate).toHaveBeenCalledWith('/');
    expect(getSiriSaved()).toMatchObject({ title: 'Call mom', at: 5 });
  });
});
