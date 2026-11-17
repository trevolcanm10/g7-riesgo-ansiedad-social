import {
  ConteoRiesgoPorNivel,
  RiskEvaluationRepository,
} from "../../domain/repositories/RiskEvaluationRepository.js";

/**
 * Minimo de estudiantes necesario para publicar un conteo agregado.
 *
 * Es la misma regla de privacidad k=5 que aplica el panel institucional:
 * un grupo con menos de cinco estudiantes no puede mostrarse, ni siquiera
 * agregado, porque permitiria reconstruir informacion individual.
 */
export const MINIMO_GRUPO = 5;

export interface RiskEvaluationCounts {
  total: number | null;
  suprimido: boolean;
  conteos: ConteoRiesgoPorNivel | null;
}

/**
 * Caso de uso que devuelve conteos por nivel de riesgo.
 *
 * A diferencia del resumen individual, este caso de uso nunca devuelve
 * identificadores de estudiante ni probabilidades: solo cuantos estudiantes
 * de cada nivel de riesgo hay dentro del conjunto consultado.
 */
export class GetRiskEvaluationCounts {
  constructor(private readonly riskEvaluationRepository: RiskEvaluationRepository) {}

  async execute(userIds: number[]): Promise<RiskEvaluationCounts> {
    const conteos = await this.riskEvaluationRepository.countLatestByUserIds(userIds);
    const total = conteos.BAJO + conteos.MEDIO + conteos.ALTO;

    if (total < MINIMO_GRUPO) {
      return { total: null, suprimido: true, conteos: null };
    }

    return { total, suprimido: false, conteos };
  }
}
