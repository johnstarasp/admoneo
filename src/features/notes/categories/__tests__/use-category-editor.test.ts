import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import en from '@/i18n/locales/en.json';
import { initI18n } from '@/i18n';

import { useCategoryEditor } from '../use-category-editor';

const mockNotes = {
  categoryNameTaken: jest.fn<Promise<boolean>, unknown[]>(),
  createCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
  updateCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
  deleteCategory: jest.fn((..._args: unknown[]) => Promise.resolve()),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));

describe('useCategoryEditor duplicate name', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.clearAllMocks());

  it('announces the duplicate-name error to screen readers when Save finds the name taken', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    mockNotes.categoryNameTaken.mockResolvedValue(true);
    const onClose = jest.fn();
    const { result } = await renderHook(() => useCategoryEditor(null, onClose));
    await act(async () => result.current.setName('Work'));
    await act(async () => result.current.save());
    expect(result.current.nameTaken).toBe(true);
    expect(announce).toHaveBeenCalledWith(en.categories.nameTaken);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not announce when the name is free', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    mockNotes.categoryNameTaken.mockResolvedValue(false);
    const { result } = await renderHook(() => useCategoryEditor(null, jest.fn()));
    await act(async () => result.current.setName('Fresh'));
    await act(async () => result.current.save());
    expect(announce).not.toHaveBeenCalled();
  });
});
