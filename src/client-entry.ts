import { startDocs } from './client.ts'

const { charonDocsArrowKeys, charonDocsSearchKey } =
  document.documentElement.dataset
startDocs({
  arrowKeys: charonDocsArrowKeys !== 'off',
  searchKey: charonDocsSearchKey !== 'off',
})
