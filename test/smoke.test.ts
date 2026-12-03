describe('environment', () => {
  it('runs in Europe/Athens', () => {
    expect(new Date(2027, 0, 1).getTimezoneOffset()).toBe(-120);
  });
});
