import { getWorkspaceMetadata } from "../services/rfiQueryService.js";

export async function getWorkspaceMetadataController(req, res) {
  const metadata = await getWorkspaceMetadata(req.user);

  return res.status(200).json({
    success: true,
    ...metadata,
  });
}