using MisionPsicosocial.Core;
using MisionPsicosocial.Services;
using UnityEngine;

namespace MisionPsicosocial.UI
{
    /// <summary>
    /// Agrega este componente a cualquier objeto persistente de la escena del simulador.
    /// Publica los puntajes en vivo hacia Angular mientras el estudiante responde.
    /// </summary>
    public class LiveScorePublisher : MonoBehaviour
    {
        [SerializeField] private ScoreManager scoreManager;

        private double lastClinical = -1;
        private double lastEthical = -1;
        private double lastNormative = -1;
        private double lastTotal = -1;

        private void Awake()
        {
            if (scoreManager == null)
            {
                scoreManager = FindObjectOfType<ScoreManager>();
            }
        }

        private void Update()
        {
            if (scoreManager == null)
            {
                return;
            }

            double clinical = scoreManager.ClinicalScore;
            double ethical = scoreManager.EthicalScore;
            double normative = scoreManager.NormativeScore;
            double total = scoreManager.TotalScore;

            if (clinical == lastClinical
                && ethical == lastEthical
                && normative == lastNormative
                && total == lastTotal)
            {
                return;
            }

            lastClinical = clinical;
            lastEthical = ethical;
            lastNormative = normative;
            lastTotal = total;

            UnityScoreBridge.PublishScores(clinical, ethical, normative, total);
        }
    }
}
