import { randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL
});

const prisma = new PrismaClient({ adapter });

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");

  return `scrypt$${salt}$${hash}`;
}

async function main() {
  console.log("Starting database seed...");

  const package1 = await prisma.roadPackage.upsert({
    where: { code: "PKG1" },
    update: {},
    create: {
      code: "PKG1",
      name: "Package 1 - Main Road",
      startChainage: 0,
      endChainage: 20000
    }
  });

  const layerDefinitions = [
    { code: "EMBANKMENT", name: "Embankment", order: 1 },
    { code: "SUBGRADE", name: "Subgrade", order: 2 },
    { code: "GSB", name: "GSB", order: 3 },
    { code: "WMM", name: "WMM", order: 4 },
    { code: "DBM", name: "DBM", order: 5 },
    { code: "BC", name: "BC", order: 6 }
  ];

  const layers = {};

  for (const definition of layerDefinitions) {
    layers[definition.code] = await prisma.layer.upsert({
      where: { code: definition.code },
      update: {
        name: definition.name,
        order: definition.order,
        active: true
      },
      create: definition
    });
  }

  const userDefinitions = [
    {
      name: "System Administrator",
      email: "admin@rfi.local",
      password: "Admin@123",
      role: "ADMIN"
    },
    {
      name: "Demo Contractor",
      email: "contractor@rfi.local",
      password: "Contractor@123",
      role: "CONTRACTOR"
    },
    {
      name: "Demo Engineer",
      email: "engineer@rfi.local",
      password: "Engineer@123",
      role: "ENGINEER"
    },
    {
      name: "Project Manager",
      email: "pm@rfi.local",
      password: "Manager@123",
      role: "PM"
    }
  ];

  const users = {};

  for (const definition of userDefinitions) {
    const { password, ...userData } = definition;

    users[definition.role] = await prisma.user.upsert({
      where: { email: definition.email },
      update: {},
      create: {
        ...userData,
        passwordHash: hashPassword(password)
      }
    });
  }

  for (const user of [
    users.CONTRACTOR,
    users.ENGINEER,
    users.PM
  ]) {
    await prisma.userPackage.upsert({
      where: {
        userId_packageId: {
          userId: user.id,
          packageId: package1.id
        }
      },
      update: {},
      create: {
        userId: user.id,
        packageId: package1.id
      }
    });
  }

  const approvalBase = Date.now() - 10 * 24 * 60 * 60 * 1000;

  const approvedRfis = [
    {
      number: "PKG1/GSB/0042",
      fromChainage: 10000,
      toChainage: 10500,
      description: "GSB construction and compaction inspection."
    },
    {
      number: "PKG1/GSB/0043",
      fromChainage: 10700,
      toChainage: 11000,
      description: "GSB construction and compaction inspection."
    }
  ];

  for (let i = 0; i < approvedRfis.length; i++) {
    const data = approvedRfis[i];
    const approvedAt = new Date(approvalBase + i * 3600000);
    const inspectedAt = new Date(approvedAt.getTime() - 3600000);
    const scheduledAt = new Date(inspectedAt.getTime() - 3600000);
    const submittedAt = new Date(scheduledAt.getTime() - 86400000);

    await prisma.rfi.upsert({
      where: { number: data.number },
      update: {},
      create: {
        ...data,
        packageId: package1.id,
        layerId: layers.GSB.id,
        createdById: users.CONTRACTOR.id,
        engineerId: users.ENGINEER.id,
        status: "APPROVED",
        revisionNumber: 0,
        submittedAt,
        scheduledAt,
        scheduledFor: scheduledAt,
        inspectedAt,
        approvedAt
      }
    });
  }

  const now = new Date();
  const currentMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );

  for (const layer of Object.values(layers)) {
    await prisma.monthlyPlanEntry.upsert({
      where: {
        packageId_layerId_month: {
          packageId: package1.id,
          layerId: layer.id,
          month: currentMonth
        }
      },
      update: {},
      create: {
        packageId: package1.id,
        layerId: layer.id,
        month: currentMonth,
        plannedKm: 0.5,
        uploadedById: users.PM.id
      }
    });
  }

  console.log("Database seed completed successfully.");
  console.log("Package: PKG1");
  console.log("Layers created: 6");
  console.log("Users created/verified: 4");
  console.log("Approved GSB stretches: 10+000–10+500, 10+700–11+000");
  console.log("Monthly plan entries: 6");
  console.log("");
  console.log("Development login credentials:");

  for (const user of userDefinitions) {
    console.log(`${user.role}: ${user.email} / ${user.password}`);
  }
}

main()
  .catch((error) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });