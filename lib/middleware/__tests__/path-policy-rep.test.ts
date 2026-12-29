import { buildLoginRedirectPath, classifyPath } from '../path-policy';

describe('rep app paths', () => {
  it('staff sign-in is public; the rep app is not', () => {
    expect(classifyPath('/rep/login', 'GET').access).toBe('public');
    expect(classifyPath('/rep', 'GET').access).toBe('authenticated');
    expect(classifyPath('/rep/anything', 'GET').access).toBe('authenticated');
  });
  it('signed out in the rep app goes to staff sign-in, elsewhere to seller sign-in', () => {
    expect(buildLoginRedirectPath('/rep', '')).toBe('/rep/login');
    expect(buildLoginRedirectPath('/erp/field/routes', '')).toBe('/login?next=%2Ferp%2Ffield%2Froutes');
    expect(buildLoginRedirectPath('/repairs', '')).toBe('/login?next=%2Frepairs');
  });
});
