import { Router } from 'express';

import { pool } from '../database.js';

import {
  cleanText,
  validEmail,
  hashToken
} from '../security.js';

const router = Router();

/* =========================================================
   IDENTIFICAR USUARIO LOGADO
========================================================= */

async function getAuthenticatedUser(req) {
  const token =
    req.cookies?.sid;

  if (!token) {
    return null;
  }

  const result =
    await pool.query(
      `SELECT
         users.id,
         users.name,
         users.email

       FROM sessions

       INNER JOIN users
         ON users.id = sessions.user_id

       WHERE sessions.token_hash = $1
         AND sessions.expires_at > NOW()

       LIMIT 1`,
      [
        hashToken(token)
      ]
    );

  return result.rows[0] || null;
}

/* =========================================================
   ENVIAR INTERESSE DE ADOCAO

   POST /api/adoptions
========================================================= */

router.post(
  '/',
  async (req, res, next) => {
    try {
      const petId =
        Number(req.body.petId);

      const adoption = {
        petName:
          cleanText(
            req.body.pet,
            100
          ),

        petType:
          cleanText(
            req.body.petType ||
              'Não informado',
            50
          ),

        adopterName:
          cleanText(
            req.body.name,
            100
          ),

        adopterEmail:
          cleanText(
            req.body.email,
            254
          ).toLowerCase(),

        adopterPhone:
          cleanText(
            req.body.phone,
            30
          ),

        adopterCity:
          cleanText(
            req.body.city,
            100
          ),

        message:
          cleanText(
            req.body.message,
            1500
          )
      };

      if (
        !Number.isInteger(petId) ||
        petId <= 0 ||
        !adoption.adopterName ||
        !validEmail(
          adoption.adopterEmail
        ) ||
        !adoption.message
      ) {
        return res
          .status(400)
          .json({
            error:
              'Preencha animal, nome, e-mail e mensagem.'
          });
      }

      const petResult =
        await pool.query(
          `SELECT
             id,
             user_id,
             name,
             species,
             adoption_status

           FROM pets

           WHERE id = $1

           LIMIT 1`,
          [
            petId
          ]
        );

      const pet =
        petResult.rows[0];

      if (!pet) {
        return res
          .status(404)
          .json({
            error:
              'Animal não encontrado.'
          });
      }

      if (
        pet.adoption_status ===
        'adotado'
      ) {
        return res
          .status(409)
          .json({
            error:
              'Este animal já foi adotado.'
          });
      }

      const result =
        await pool.query(
          `INSERT INTO adoptions
           (
             pet_id,
             pet_name,
             pet_type,
             adopter_name,
             adopter_email,
             adopter_phone,
             adopter_city,
             message
           )

           VALUES
           (
             $1,
             $2,
             $3,
             $4,
             $5,
             $6,
             $7,
             $8
           )

           RETURNING
             id,

             pet_id
               AS "petId",

             pet_name
               AS "petName",

             status,

             created_at
               AS "createdAt"`,
          [
            pet.id,
            pet.name,
            pet.species ||
              adoption.petType,

            adoption.adopterName,
            adoption.adopterEmail,

            adoption.adopterPhone ||
              null,

            adoption.adopterCity ||
              null,

            adoption.message
          ]
        );

      return res
        .status(201)
        .json({
          message:
            'Interesse enviado ao responsável pelo animal.',

          adoption:
            result.rows[0]
        });

    } catch (error) {
      next(error);
    }
  }
);

/* =========================================================
   LISTAR INTERESSES RECEBIDOS

   GET /api/adoptions/received
========================================================= */

router.get(
  '/received',
  async (req, res, next) => {
    try {
      const user =
        await getAuthenticatedUser(req);

      if (!user) {
        return res
          .status(401)
          .json({
            error:
              'Faça login para visualizar os interesses recebidos.'
          });
      }

      const result =
        await pool.query(
          `SELECT
             adoptions.id,

             adoptions.pet_id
               AS "petId",

             adoptions.pet_name
               AS "petName",

             adoptions.pet_type
               AS "petType",

             adoptions.adopter_name
               AS "adopterName",

             adoptions.adopter_email
               AS "adopterEmail",

             adoptions.adopter_phone
               AS "adopterPhone",

             adoptions.adopter_city
               AS "adopterCity",

             adoptions.message,
             adoptions.status,

             adoptions.created_at
               AS "createdAt"

           FROM adoptions

           INNER JOIN pets
             ON pets.id =
                adoptions.pet_id

           WHERE pets.user_id = $1

           ORDER BY
             adoptions.created_at DESC`,
          [
            user.id
          ]
        );

      return res.json({
        interests:
          result.rows
      });

    } catch (error) {
      next(error);
    }
  }
);

export default router;