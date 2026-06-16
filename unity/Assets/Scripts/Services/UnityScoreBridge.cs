using System.Globalization;
using System.Runtime.InteropServices;
using UnityEngine;

namespace MisionPsicosocial.Services
{
    public static class UnityScoreBridge
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void SaveUnityScoresToBrowser(string json);
#endif

        public static void PublishScores(double clinical, double ethical, double normative, double total)
        {
            string json = string.Format(
                CultureInfo.InvariantCulture,
                "{{\"clinicalScore\":{0:0.##},\"ethicalScore\":{1:0.##},\"normativeScore\":{2:0.##},\"totalScore\":{3:0.##}}}",
                clinical,
                ethical,
                normative,
                total
            );

#if UNITY_WEBGL && !UNITY_EDITOR
            try
            {
                SaveUnityScoresToBrowser(json);
            }
            catch (System.Exception ex)
            {
                Debug.LogWarning("UnityScoreBridge: " + ex.Message);
            }
#else
            Debug.Log("Live scores: " + json);
#endif
        }
    }
}
