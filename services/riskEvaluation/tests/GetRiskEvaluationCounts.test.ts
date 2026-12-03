import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GetRiskEvaluationCounts } from "../src/application/useCases/GetRiskEvaluationCounts.js";
import { RiskEvaluation } from "../src/domain/entities/RiskEvaluation.js";
import {
  ConteoRiesgoPorNivel,
  RiskEvaluationRepository,
} from "../src/domain/repositories/RiskEvaluationRepository.js";

/**
 * Repositorio de mentira: devuelve los conteos que se le indiquen y falla en
 * cualquier otra operacion, porque estas pruebas solo cubren el caso de uso.
 */
class RepositorioFalso implements RiskEvaluationRepository {
  constructor(private readonly conteos: ConteoRiesgoPorNivel) {}

  async save(): Promise<RiskEvaluation> {
    throw new Error("no se usa en esta prueba");
  }

  async findById(): Promise<RiskEvaluation | null> {
    throw new Error("no se usa en esta prueba");
  }

  async findByUserId(): Promise<RiskEvaluation[]> {
    throw new Error("no se usa en esta prueba");
  }

  async countLatestByUserIds(): Promise<ConteoRiesgoPorNivel> {
    return this.conteos;
  }
}

function casoDeUso(conteos: ConteoRiesgoPorNivel): GetRiskEvaluationCounts {
  return new GetRiskEvaluationCounts(new RepositorioFalso(conteos));
}

describe("GetRiskEvaluationCounts", () => {
  it("suprime la respuesta cuando el total es menor que cinco", async () => {
    const resultado = await casoDeUso({ BAJO: 2, MEDIO: 1, ALTO: 0 }).execute([1, 2, 3]);

    assert.equal(resultado.total, null);
    assert.equal(resultado.suprimido, true);
    assert.equal(resultado.conteos, null);
  });

  it("publica como null un nivel con menos de cinco estudiantes", async () => {
    const resultado = await casoDeUso({ BAJO: 8, MEDIO: 0, ALTO: 2 }).execute([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);

    assert.equal(resultado.suprimido, false);
    assert.equal(resultado.conteos?.BAJO, 8);
    assert.equal(resultado.conteos?.MEDIO, null);
    assert.equal(resultado.conteos?.ALTO, null);
  });

  it("oculta el total cuando se suprime un nivel", async () => {
    // Con el total y los niveles visibles, el nivel oculto se reconstruye
    // restando: publicar el total dejaria expuesto el conteo suprimido.
    const resultado = await casoDeUso({ BAJO: 8, MEDIO: 6, ALTO: 1 }).execute([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);

    assert.equal(resultado.total, null);
    assert.equal(resultado.conteos?.BAJO, 8);
    assert.equal(resultado.conteos?.MEDIO, 6);
    assert.equal(resultado.conteos?.ALTO, null);
  });

  it("publica el total cuando ningun nivel se suprime", async () => {
    const resultado = await casoDeUso({ BAJO: 12, MEDIO: 30, ALTO: 8 }).execute([1, 2, 3]);

    assert.equal(resultado.total, 50);
    assert.equal(resultado.suprimido, false);
    assert.deepEqual(resultado.conteos, { BAJO: 12, MEDIO: 30, ALTO: 8 });
  });

  it("publica un nivel que alcanza exactamente el minimo", async () => {
    const resultado = await casoDeUso({ BAJO: 5, MEDIO: 0, ALTO: 0 }).execute([1, 2, 3, 4, 5]);

    assert.equal(resultado.conteos?.BAJO, 5);
    assert.equal(resultado.conteos?.MEDIO, null);
  });

  it("suprime la respuesta cuando ningun nivel alcanza el minimo", async () => {
    // 4 + 4 + 4 = 12 estudiantes: hay grupo suficiente, pero ningun nivel
    // llega al minimo de privacidad.
    const resultado = await casoDeUso({ BAJO: 4, MEDIO: 4, ALTO: 4 }).execute([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);

    assert.equal(resultado.total, null);
    assert.equal(resultado.suprimido, true);
    assert.equal(resultado.conteos, null);
  });
});
