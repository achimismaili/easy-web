import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Integration files launch real Astro builds, Git and Windows ancestor checks.
        fileParallelism: false,
    },
});
