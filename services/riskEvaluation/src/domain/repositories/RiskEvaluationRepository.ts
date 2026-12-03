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

/**
 * Conteo de estudiantes por nivel de riesgo listo para publicar.
 *
 * Cada nivel con menos de cinco estudiantes viene en null: publicar su
 * numero, aunque sea agregado, permitiria deducir el nivel de riesgo de una
 * persona concreta eligiendo bien el conjunto consultado.
 */
export interface ConteoRiesgoPublicable {
  BAJO: number | null;
  MEDIO: number | null;
  ALTO: number | null;
}

export interface RiskEvaluationRepository {
  save(riskEvaluation: RiskEvaluation): Promise<RiskEvaluation>;
  findById(id: number): Promise<RiskEvaluation | null>;
  findByUserId(userId: number): Promise<RiskEvaluation[]>;
  countLatestByUserIds(userIds: number[]): Promise<ConteoRiesgoPorNivel>;
}
