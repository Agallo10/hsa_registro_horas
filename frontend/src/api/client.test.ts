import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore, USER_STORAGE_KEY } from './client';

describe('tokenStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('guarda y recupera tokens', () => {
    tokenStore.set('access-token', 'refresh-token');
    expect(tokenStore.getAccess()).toBe('access-token');
    expect(tokenStore.getRefresh()).toBe('refresh-token');
  });

  it('limpia tokens y datos de usuario', () => {
    tokenStore.set('access-token', 'refresh-token');
    localStorage.setItem(USER_STORAGE_KEY, '{"id":"1"}');

    tokenStore.clear();

    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
    expect(localStorage.getItem(USER_STORAGE_KEY)).toBeNull();
  });
});
