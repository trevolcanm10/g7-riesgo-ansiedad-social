import {
  ConteoRiesgoPublicable,
  RiskEvaluationRepository,
} from "../../domain/repositories/RiskEvaluationRepository.js";

/**
 * Minimo de estudiantes necesario para publicar un conteo agregado.
 *
 * Es la misma regla de privacidad k=5 que aplica el panel institucional:
 * un grupo con menos de cinco estudiantes no puede mostrarse, ni siquiera
 * agregado, porque permitiria reconstruir informacion individual. La regla se
 * aplica por separado a cada nivel de riesgo.
 */
export const MINIMO_GRUPO = 5;

export interface RiskEvaluationCounts {
  total: number | null;
  suprimido: boolean;
  conteos: ConteoRiesgoPublicable | null;
}

/**
 * Caso de uso que devuelve conteos por nivel de riesgo.
 *
 * A diferencia del resumen individual, este caso de uso nunca devuelve
 * identificadores de estudiante ni probabilidades: solo cuantos estudiantes
 * de cada nivel de riesgo hay dentro del conjunto consultado.
 *
 * La regla de privacidad k=5 se aplica a cada nivel por separado: un nivel
 * con menos de cinco estudiantes se publica como null. El total tambien se
 * oculta cuando se suprime un nivel, porque con el total y los niveles
 * visibles el nivel oculto se reconstruye restando.
 */
export class GetRiskEvaluationCounts {
  constructor(private readonly riskEvaluationRepository: RiskEvaluationRepository) {}

  async execute(userIds: number[]): Promise<RiskEvaluationCounts> {
    const conteos = await this.riskEvaluationRepository.countLatestByUserIds(userIds);
    const total = conteos.BAJO + conteos.MEDIO + conteos.ALTO;

    if (total < MINIMO_GRUPO) {
      return { total: null, suprimido: true, conteos: null };
    }

    const publicables: ConteoRiesgoPublicable = {
      BAJO: this.conteoPublicable(conteos.BAJO),
      MEDIO: this.conteoPublicable(conteos.MEDIO),
      ALTO: this.conteoPublicable(conteos.ALTO),
    };

    const niveles = Object.values(publicables);
    const suprimidos = niveles.filter((conteo) => conteo === null).length;

    if (suprimidos === niveles.length) {
      // Ningun nivel alcanza el minimo: no hay nada publicable.
      return { total: null, suprimido: true, conteos: null };
    }

    return {
      total: suprimidos > 0 ? null : total,
      suprimido: false,
      conteos: publicables,
    };
  }

  /**
   * Devuelve el conteo de un nivel solo cuando alcanza el minimo de privacidad.
   */
  private conteoPublicable(conteo: number): number | null {
    return conteo >= MINIMO_GRUPO ? conteo : null;
  }
}
