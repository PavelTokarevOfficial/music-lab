import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
    ...fsd.configs.recommended,
    {
        // Entities expose reusable presentational components; they can be
        // consumed by one page today and reused by other slices later.
        files: ['./src/entities/**'],
        rules: {
            'fsd/insignificant-slice': 'off',
        },
    },
])
