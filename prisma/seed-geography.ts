
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DIRECT_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL is missing from the environment.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const SOURCE = "Survey Department of Nepal";
const SOURCE_VERSION = "COD-AB v02 — 2024";

const geography = [
  {
    province: "Koshi",
    districts: [
      "Bhojpur",
      "Dhankuta",
      "Ilam",
      "Jhapa",
      "Khotang",
      "Morang",
      "Okhaldhunga",
      "Panchthar",
      "Sankhuwasabha",
      "Solukhumbu",
      "Sunsari",
      "Taplejung",
      "Terhathum",
      "Udayapur",
    ],
  },
  {
    province: "Madhesh",
    districts: [
      "Bara",
      "Dhanusha",
      "Mahottari",
      "Parsa",
      "Rautahat",
      "Saptari",
      "Sarlahi",
      "Siraha",
    ],
  },
  {
    province: "Bagmati",
    districts: [
      "Bhaktapur",
      "Chitwan",
      "Dhading",
      "Dolakha",
      "Kathmandu",
      "Kavrepalanchok",
      "Lalitpur",
      "Makwanpur",
      "Nuwakot",
      "Ramechhap",
      "Rasuwa",
      "Sindhuli",
      "Sindhupalchok",
    ],
  },
  {
    province: "Gandaki",
    districts: [
      "Baglung",
      "Gorkha",
      "Kaski",
      "Lamjung",
      "Manang",
      "Mustang",
      "Myagdi",
      "Nawalpur",
      "Parbat",
      "Syangja",
      "Tanahun",
    ],
  },
  {
    province: "Lumbini",
    districts: [
      "Arghakhanchi",
      "Banke",
      "Bardiya",
      "Dang",
      "Eastern Rukum",
      "Gulmi",
      "Kapilvastu",
      "Nawalparasi West",
      "Palpa",
      "Pyuthan",
      "Rolpa",
      "Rupandehi",
    ],
  },
  {
    province: "Karnali",
    districts: [
      "Dailekh",
      "Dolpa",
      "Humla",
      "Jajarkot",
      "Jumla",
      "Kalikot",
      "Mugu",
      "Salyan",
      "Surkhet",
      "Western Rukum",
    ],
  },
  {
    province: "Sudurpashchim",
    districts: [
      "Achham",
      "Baitadi",
      "Bajhang",
      "Bajura",
      "Dadeldhura",
      "Darchula",
      "Doti",
      "Kailali",
      "Kanchanpur",
    ],
  },
];

async function seedGeography() {
  const expectedDistrictCount = geography.reduce(
    (total, item) => total + item.districts.length,
    0,
  );

  if (geography.length !== 7 || expectedDistrictCount !== 77) {
    throw new Error(
      `Geography data check failed: ${geography.length} provinces, ${expectedDistrictCount} districts.`,
    );
  }

  await prisma.$transaction(
  async (tx) => {
    for (const item of geography) {
      const province = await tx.province.upsert({
        where: {
          name: item.province,
        },
        create: {
          name: item.province,
          source: SOURCE,
          sourceVersion: SOURCE_VERSION,
        },
        update: {
          source: SOURCE,
          sourceVersion: SOURCE_VERSION,
        },
      });

      for (const districtName of item.districts) {
        await tx.district.upsert({
          where: {
            provinceId_name: {
              provinceId: province.id,
              name: districtName,
            },
          },
          create: {
            provinceId: province.id,
            name: districtName,
            source: SOURCE,
            sourceVersion: SOURCE_VERSION,
          },
          update: {
            source: SOURCE,
            sourceVersion: SOURCE_VERSION,
          },
        });
      }
    }
      },
  {
    maxWait: 10_000,
    timeout: 60_000,
  },
);

  const [provinceCount, districtCount] = await Promise.all([
    prisma.province.count(),
    prisma.district.count(),
  ]);

  console.log("Nepal geography seed completed.");
  console.log(`Provinces in database: ${provinceCount}`);
  console.log(`Districts in database: ${districtCount}`);

  if (provinceCount !== 7 || districtCount !== 77) {
    throw new Error(
      "Database geography counts do not match the expected 7 provinces and 77 districts.",
    );
  }
}

seedGeography()
  .catch((error: unknown) => {
    console.error("Geography seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
