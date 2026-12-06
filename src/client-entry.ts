import { startDocs } from './client.ts'

const { elysiumArrowKeys, elysiumSearchKey } = document.documentElement.dataset
startDocs({
  arrowKeys: elysiumArrowKeys !== 'off',
  searchKey: elysiumSearchKey !== 'off',
})
