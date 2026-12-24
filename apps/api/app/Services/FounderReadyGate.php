<?php
namespace App\Services;
use App\Models\{EvidenceItem,GateDefinition,Project,User};
class FounderReadyGate {
    public const CRITERIA = [
        'learning_path_completed' => 'Foundation learning path completed',
        'project_profile_complete' => 'Project profile complete',
        'problem_evidence_confirmed' => 'Problem evidence confirmed by Instructor or Mentor',
        'mentor_pitch_ready' => 'Verified Mentor confirmed pitch readiness',
        'no_open_revisions' => 'No mandatory revision request open',
    ];
    public function definition(): GateDefinition {
        $gate = GateDefinition::firstOrCreate(['key'=>'founder_ready'],
            ['name'=>'Founder-ready','unlock'=>'Project becomes visible for investor connection.']);
        foreach (self::CRITERIA as $key=>$title) {
            $gate->criteria()->firstOrCreate(['key'=>$key],
                ['title'=>$title,'sort_order'=>array_search($key,array_keys(self::CRITERIA),true)+1]);
        }
        return $gate;
    }
    /** Evaluate from evidence only; records history and updates stage. */
    public function evaluate(Project $project, ?User $actor = null): array {
        $memberIds = $project->members()->where('status','active')->pluck('user_id');
        $profileFields = ['problem','target_customer','solution','business_model','funding_ask'];
        $missingFields = array_values(array_filter($profileFields, fn($f)=>blank($project->{$f})));
        $results = [
            'learning_path_completed' => EvidenceItem::whereIn('user_id',$memberIds)
                ->where('kind','learning_path_completed')->where('trust_label','system_recorded')
                ->where('status','recorded')->exists(),
            'project_profile_complete' => $missingFields === [],
            'problem_evidence_confirmed' => $project->evidence()
                ->where('kind','problem_evidence')
                ->where('trust_label','confirmed_by_related_party')
                ->whereNotNull('confirmed_by_user_id')->where('status','recorded')->exists(),
            'mentor_pitch_ready' => $project->feedback()
                ->where('kind','pitch_ready')->where('author_role','mentor')
                ->whereHas('author.roleProfiles', fn($q)=>$q->where('role','mentor')
                    ->where('status','active')->where('verification_status','verified'))
                ->exists(),
            'no_open_revisions' => ! $project->feedback()
                ->where('kind','revision_required')->where('status','open')->exists(),
        ];
        $criteria = [];
        foreach (self::CRITERIA as $key=>$title) {
            $criteria[] = ['key'=>$key,'title'=>$title,'passed'=>$results[$key],
                'next_action'=>$results[$key] ? null : 'complete_'.$key,
                'missing_fields'=>$key==='project_profile_complete' ? $missingFields : []];
        }
        $passed = ! in_array(false,$results,true);
        $gate = $this->definition();
        $evaluation = $project->gateEvaluations()->create([
            'gate_definition_id'=>$gate->id,'result'=>$passed?'passed':'failed',
            'criteria_results'=>$criteria,'evaluated_by_user_id'=>$actor?->id,'evaluated_at'=>now(),
        ]);
        // A funded project keeps its stage while the gate still passes; commitment
        // confirmation is recorded separately and never changes gate evidence.
        $project->update($passed
            ? ['stage'=>$project->stage==='funded' ? 'funded' : 'founder_ready',
               'pitch_status'=>$project->stage==='funded' ? 'funded' : 'pitching']
            : ['stage'=>'building','pitch_status'=>'draft']);
        if ($passed) app(BadgeAwarder::class)->backfill();
        return ['passed'=>$passed,'criteria'=>$criteria,'evaluation'=>$evaluation,
            'next_missing'=>collect($criteria)->firstWhere('passed',false)];
    }
}
