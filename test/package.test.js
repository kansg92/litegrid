import test from 'node:test';

test('패키지 이름으로 셀 편집 라이브러리를 불러올 수 있다', async () => {
  await import('litegrid-core');
});
