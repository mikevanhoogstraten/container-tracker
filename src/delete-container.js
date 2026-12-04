export async function deleteActiveContainer(db,id){
 const {data,error}=await db.from('containers').delete().eq('id',id).eq('archived',false).select('id').maybeSingle();
 if(error?.message==='tracker_container_has_documents'){
  throw new Error('Deze container heeft nog documenten. Verwijder die eerst via Details of kies Archiveren.');
 }
 if(error)throw new Error('Verwijderen kon niet worden bevestigd. Vernieuw de lijst voordat je het opnieuw probeert.');
 if(data?.id!==id)throw new Error('De container is niet verwijderd. Vernieuw de lijst en controleer of hij nog actief is.');
 return data.id;
}
