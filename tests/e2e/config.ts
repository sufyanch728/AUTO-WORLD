/** Shared settings for the end-to-end suite. The database is throwaway, so these are not secrets. */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200);

export const E2E_ADMIN = {
  email: "e2e-admin@example.test",
  name: "E2E Admin",
  password: "e2e password for testing only",
};
