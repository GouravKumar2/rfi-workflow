import { beforeAll, describe, it, expect } from "vitest";
import request from "supertest";

process.env.DATABASE_URL ??=
  "postgresql://rfi:rfi_dev_password@localhost:5432/rfi_workflow?schema=public";

const { default: app } = await import("../../src/app.js");

describe("RFI route authentication", () => {
  it("rejects RFI creation without authentication", async () => {
    const response = await request(app)
      .post("/api/rfis")
      .send({
        packageId: "00000000-0000-4000-8000-000000000001",
        layerId: "00000000-0000-4000-8000-000000000002",
        fromChainage: 10000,
        toChainage: 10500,
        description: "Test RFI creation"
      });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("rejects RFI submission without authentication", async () => {
    const response = await request(app)
      .post("/api/rfis/00000000-0000-4000-8000-000000000001/submit")
      .send({});

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("does not expose an unprotected RFI route", async () => {
    const response = await request(app)
      .get("/api/rfis");

    expect(response.status).toBe(401);
  });
});