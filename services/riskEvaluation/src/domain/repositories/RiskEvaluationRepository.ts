import { RiskEvaluation } from "../entities/RiskEvaluation.js";

/**
 * Conteo de estudiantes por nivel de riesgo.
 *
 * Solo se publica de forma agregada: el repositorio nunca devuelve
 * identificadores de estudiante ni probabilidades individuales.
 */
export interface ConteoRiesgoPorNivel {
  BAJO: number;
  MEDIO: number;
  ALTO: number;
}

export interface RiskEvaluationRepository {
  save(riskEvaluation: RiskEvaluation): Promise<RiskEvaluation>;
  findById(id: number): Promise<RiskEvaluation | null>;
  findByUserId(userId: number): Promise<RiskEvaluation[]>;
  countLatestByUserIds(userIds: number[]): Promise<ConteoRiesgoPorNivel>;
}
