import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../../src/lib/prisma.js";
import { createAccessToken } from "../../src/services/authService.js";

process.env.JWT_SECRET ??= "integration_test_secret_change_me_32_chars";

const { default: app } = await import("../../src/app.js");

const packageCode = "IT-PANEL";
const contractorEmail = "panel-contractor@rfi.test";
const engineerEmail = "panel-engineer@rfi.test";

let packageRecord;
let layers;
let contractorToken;
let engineerToken;

async function createRfi(layerCode, fromChainage, toChainage) {
  const response = await request(app)
    .post("/api/rfis")
    .set("Authorization", `Bearer ${contractorToken}`)
    .send({
      packageId: packageRecord.id,
      layerId: layers[layerCode].id,
      fromChainage,
      toChainage,
      description: `Integration test RFI for ${layerCode} from ${fromChainage} to ${toChainage}.`,
    });

  expect(response.status).toBe(201);
  return response.body.rfi;
}

async function submitRfi(rfi) {
  return request(app)
    .post(`/api/rfis/${rfi.id}/submit`)
    .set("Authorization", `Bearer ${contractorToken}`)
    .send({ expectedVersion: rfi.version });
}

async function moveToInspected(rfi) {
  const submitted = await submitRfi(rfi);
  expect(submitted.status).toBe(200);

  const scheduled = await request(app)
    .post(`/api/rfis/${rfi.id}/schedule`)
    .set("Authorization", `Bearer ${engineerToken}`)
    .send({
      expectedVersion: submitted.body.rfi.version,
      scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
  expect(scheduled.status).toBe(200);

  const inspected = await request(app)
    .post(`/api/rfis/${rfi.id}/inspect`)
    .set("Authorization", `Bearer ${engineerToken}`)
    .send({ expectedVersion: scheduled.body.rfi.version });
  expect(inspected.status).toBe(200);
  return inspected.body.rfi;
}

describe("Panel scenario integration tests", () => {
  beforeAll(async () => {
    const suffix = randomUUID();

    packageRecord = await prisma.roadPackage.upsert({
      where: { code: packageCode },
      update: {
        name: "Integration Test Package",
        startChainage: 0,
        endChainage: 20000,
        active: true,
      },
      create: {
        code: packageCode,
        name: "Integration Test Package",
        startChainage: 0,
        endChainage: 20000,
      },
    });

    await prisma.rfi.deleteMany({
      where: { packageId: packageRecord.id },
    });

    const definitions = [
      { code: "IT-EMBANKMENT", name: "IT Embankment", order: 1 },
      { code: "IT-SUBGRADE", name: "IT Subgrade", order: 2 },
      { code: "IT-GSB", name: "IT GSB", order: 3 },
      { code: "IT-WMM", name: "IT WMM", order: 4 },
      { code: "IT-DBM", name: "IT DBM", order: 5 },
      { code: "IT-BC", name: "IT BC", order: 6 },
    ];

    layers = {};
    for (const definition of definitions) {
      layers[definition.code] = await prisma.layer.upsert({
        where: { code: definition.code },
        update: {
          name: definition.name,
          order: definition.order,
          active: true,
        },
        create: definition,
      });
    }

    const contractor = await prisma.user.upsert({
      where: { email: contractorEmail },
      update: { role: "CONTRACTOR", active: true },
      create: {
        name: "Panel Test Contractor",
        email: contractorEmail,
        passwordHash: `test-${suffix}`,
        role: "CONTRACTOR",
      },
    });

    const engineer = await prisma.user.upsert({
      where: { email: engineerEmail },
      update: { role: "ENGINEER", active: true },
      create: {
        name: "Panel Test Engineer",
        email: engineerEmail,
        passwordHash: `test-${suffix}`,
        role: "ENGINEER",
      },
    });

    await prisma.userPackage.upsert({
      where: {
        userId_packageId: {
          userId: contractor.id,
          packageId: packageRecord.id,
        },
      },
      update: {},
      create: { userId: contractor.id, packageId: packageRecord.id },
    });

    await prisma.userPackage.upsert({
      where: {
        userId_packageId: {
          userId: engineer.id,
          packageId: packageRecord.id,
        },
      },
      update: {},
      create: { userId: engineer.id, packageId: packageRecord.id },
    });

    contractorToken = createAccessToken(contractor);
    engineerToken = createAccessToken(engineer);

    await prisma.rfi.createMany({
      data: [
        {
          number: `${packageCode}/IT-GSB/SEED-1`,
          packageId: packageRecord.id,
          layerId: layers["IT-GSB"].id,
          fromChainage: 10000,
          toChainage: 10500,
          description: "Approved GSB interval for integration testing.",
          status: "APPROVED",
          createdById: contractor.id,
          engineerId: engineer.id,
          approvedAt: new Date(),
        },
        {
          number: `${packageCode}/IT-GSB/SEED-2`,
          packageId: packageRecord.id,
          layerId: layers["IT-GSB"].id,
          fromChainage: 10700,
          toChainage: 11000,
          description: "Approved GSB interval for integration testing.",
          status: "APPROVED",
          createdById: contractor.id,
          engineerId: engineer.id,
          approvedAt: new Date(),
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("rejects missing previous-layer coverage, partially approves and creates the rejected remainder, enforces Variant D, and allows only one concurrent approval", async () => {
    // Panel scenario 1: the WMM request must identify the uncovered GSB stretch.
    const invalidWmm = await createRfi("IT-WMM", 10000, 11000);
    const missingCoverage = await submitRfi(invalidWmm);

    expect(missingCoverage.status).toBe(422);
    expect(missingCoverage.body.message).toContain("10+500");
    expect(missingCoverage.body.message).toContain("10+700");

    // Panel scenario 2: partial approval creates the rejected remainder revision.
    const partialCandidate = await createRfi("IT-WMM", 10000, 10500);
    const inspectedPartialCandidate = await moveToInspected(partialCandidate);

    const partial = await request(app)
      .post(`/api/rfis/${partialCandidate.id}/partially-approve`)
      .set("Authorization", `Bearer ${engineerToken}`)
      .send({
        expectedVersion: inspectedPartialCandidate.version,
        approvedFromChainage: 10000,
        approvedToChainage: 10300,
      });

    expect(partial.status).toBe(200);
    expect(partial.body.rfi.status).toBe("APPROVED");
    expect(partial.body.rfi.fromChainage).toBe(10000);
    expect(partial.body.rfi.toChainage).toBe(10300);
    expect(partial.body.rejectedRevisions).toHaveLength(1);
    expect(partial.body.rejectedRevisions[0]).toMatchObject({
      number: `${partialCandidate.number}/R1`,
      status: "REJECTED",
      fromChainage: 10300,
      toChainage: 10500,
      parentRfiId: partialCandidate.id,
    });

    // Panel scenario 3: two approvals with the same version yield one success and one 409.
    const concurrentCandidate = await createRfi("IT-EMBANKMENT", 12000, 12100);
    const inspectedConcurrentCandidate = await moveToInspected(concurrentCandidate);

    const approvePayload = {
      expectedVersion: inspectedConcurrentCandidate.version,
    };

    const [firstApproval, secondApproval] = await Promise.all([
      request(app)
        .post(`/api/rfis/${concurrentCandidate.id}/approve`)
        .set("Authorization", `Bearer ${engineerToken}`)
        .send(approvePayload),
      request(app)
        .post(`/api/rfis/${concurrentCandidate.id}/approve`)
        .set("Authorization", `Bearer ${engineerToken}`)
        .send(approvePayload),
    ]);

    expect([firstApproval.status, secondApproval.status].sort()).toEqual([200, 409]);

    // Panel scenario 4 / Variant D: an 80m request is rejected when it does not fill a gap.
    const shortCandidate = await createRfi("IT-EMBANKMENT", 13000, 13080);
    const shortSubmission = await submitRfi(shortCandidate);

    expect(shortSubmission.status).toBe(422);
    expect(shortSubmission.body.message).toContain("100 metres");
  });
});
