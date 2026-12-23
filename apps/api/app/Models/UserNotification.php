<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class UserNotification extends Model {
    protected $fillable = ['user_id','type','title','body','subject_type','subject_id','read_at'];
    protected function casts(): array { return ['read_at'=>'datetime']; }
}
