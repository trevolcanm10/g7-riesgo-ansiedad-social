import { Request, Response } from "express";
import { logger } from "../../config/logger.js";
import { CreateRiskEvaluation } from "../../application/useCases/CreateRiskEvaluation.js";
import { GetRiskEvaluationCounts } from "../../application/useCases/GetRiskEvaluationCounts.js";
import { GetRiskEvaluationHistory } from "../../application/useCases/GetRiskEvaluationHistory.js";
import { createRiskEvaluationSchema } from "../dtos/CreateRiskEvaluationDTO.js";

/**
 * Tope de identificadores por consulta agregada.
 *
 * Evita que una sola peticion genere un IN con miles de marcadores.
 */
export const MAXIMO_IDENTIFICADORES = 500;

export class RiskEvaluationController {
  private readonly createRiskEvaluation: CreateRiskEvaluation;
  private readonly getRiskEvaluationHistory: GetRiskEvaluationHistory;
  private readonly getRiskEvaluationCounts: GetRiskEvaluationCounts;

  constructor(
    createRiskEvaluation: CreateRiskEvaluation,
    getRiskEvaluationHistory: GetRiskEvaluationHistory,
    getRiskEvaluationCounts: GetRiskEvaluationCounts,
  ) {
    this.createRiskEvaluation = createRiskEvaluation;
    this.getRiskEvaluationHistory = getRiskEvaluationHistory;
    this.getRiskEvaluationCounts = getRiskEvaluationCounts;
  }

  async getCounts(req: Request, res: Response): Promise<void> {
    const userIds = this.identificadoresValidos(req.body?.userIds);

    if (userIds.length === 0) {
      res.status(400).json({ message: "Debe indicar el parametro userIds" });

      return;
    }

    if (userIds.length > MAXIMO_IDENTIFICADORES) {
      res.status(400).json({
        message: `Se admiten como maximo ${MAXIMO_IDENTIFICADORES} identificadores por consulta`,
      });

      return;
    }

    logger.info(
      { userId: req.userId, identifiers: userIds.length },
      "Consulta de conteos agregados de riesgo",
    );

    const resultado = await this.getRiskEvaluationCounts.execute(userIds);

    res.status(200).json(resultado);
  }

  private identificadoresValidos(bruto: unknown): number[] {
    if (!Array.isArray(bruto)) {
      return [];
    }

    return bruto
      .map((valor) => Number(valor))
      .filter((valor) => Number.isInteger(valor) && valor > 0);
  }

  async getMyHistory(req: Request, res: Response): Promise<void> {
    if (req.userId === undefined) {
      res.status(401).json({
        message: "Usuario no autenticado",
      });

      return;
    }

    const evaluations = await this.getRiskEvaluationHistory.execute(req.userId);

    res.status(200).json(
      evaluations.map((riskEvaluation) => ({
        id: riskEvaluation.getId(),
        userId: riskEvaluation.getUserId(),
        anxietyProbability: riskEvaluation.getAnxietyProbability(),
        riskLevel: riskEvaluation.getRiskLevel(),
        explanation: riskEvaluation.getExplanation(),
        recommendations: riskEvaluation.getRecommendations(),
        aiReport: riskEvaluation.getAiReport(),
        shapExplanation: riskEvaluation.getShapExplanation() ?? null,
        createdAt: riskEvaluation.getCreatedAt(),
      })),
    );
  }

  async create(req: Request, res: Response): Promise<void> {
    if (req.userId === undefined) {
      res.status(401).json({
        message: "Usuario no autenticado",
      });

      return;
    }

    const inputData = createRiskEvaluationSchema.parse(req.body);

    const riskEvaluation = await this.createRiskEvaluation.execute({
      ...inputData,
      userId: req.userId,
    });

    // Tal vez crear un DTO para la respuesta
    res.status(201).json({
      id: riskEvaluation.getId(),
      userId: riskEvaluation.getUserId(),
      anxietyProbability: riskEvaluation.getAnxietyProbability(),
      riskLevel: riskEvaluation.getRiskLevel(),
      explanation: riskEvaluation.getExplanation(),
      recommendations: riskEvaluation.getRecommendations(),
      aiReport: riskEvaluation.getAiReport(),
      shapExplanation: riskEvaluation.getShapExplanation() ?? null,
      createdAt: riskEvaluation.getCreatedAt(),
    });
  }
}
