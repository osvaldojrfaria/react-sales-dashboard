import { setupServer } from 'msw/node'
import { createDb } from '../mocks/db'
import { generateDataset } from '../mocks/generate'
import { createHandlers } from '../mocks/handlers'

export const dataset = generateDataset()
export const db = createDb(dataset)
export const server = setupServer(...createHandlers(db))
