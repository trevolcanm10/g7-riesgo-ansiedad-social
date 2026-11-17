import { RequestHandler, Router } from "express";
import { RiskEvaluationController } from "../controllers/RiskEvaluationController.js";
import { createRoleMiddleware } from "../middlewares/roleMiddleware.js";

export const createRiskEvaluationRouter = (
  riskEvaluationController: RiskEvaluationController,
  authMiddleware: RequestHandler,
): Router => {
  const router = Router();

  // Conteo agregado por nivel de riesgo. Es un POST para no dejar
  // identificadores de estudiante en la URL ni en los registros del proxy.
  router.post(
    "/summary/counts",
    authMiddleware,
    createRoleMiddleware("PERSONAL_UNAYOE", "ADMINISTRADOR"),
    (req, res) => riskEvaluationController.getCounts(req, res),
  );

  router.get(
    "/me/history",
    authMiddleware,
    createRoleMiddleware("ESTUDIANTE", "ADMINISTRADOR"),
    (req, res) => riskEvaluationController.getMyHistory(req, res),
  );

  router.post(
    "/",
    authMiddleware,
    createRoleMiddleware("ESTUDIANTE", "ADMINISTRADOR"),
    (req, res) => riskEvaluationController.create(req, res),
  );

  return router;
};
