import { failure, json } from "@/lib/http";
import {
  listDirectoryEmployees,
  requireHrAffairs,
} from "@/lib/hraffairs/store";

export async function GET() {
  try {
    const { db } = await requireHrAffairs(false);
    const employees = await listDirectoryEmployees(db);
    return json({ employees });
  } catch (e) {
    return failure(e);
  }
}
